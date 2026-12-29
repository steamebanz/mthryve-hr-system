#!/usr/bin/env python3
"""Build a local, non-writing review manifest from the cleaned XLSX export."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import posixpath
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET


NS = {
    "a": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
EXPECTED_SHEETS = (
    "Application Form",
    "Employee Information",
    "OJT Application Form",
    "OJT Information Form",
    "Intern Master",
    "Time Tracker",
    "Requirement List",
    "HR Summary",
    "Master List",
)
EXCLUDED_SHEETS = (
    "Form Responses 6",
    "Account Request Monitoring Form",
    "Attendance Audit",
    "Sync Debug",
    "Copy of Intern Master",
    "MThryve - MANPOWER",
    "MThryve - ATTENDANCE",
)
SHEET_RULES = {
    "Application Form": {
        "module": "ATS / Recruitment",
        "tables": ["applicants", "ats_applications", "recruitment_records"],
        "required": ["Full name", "Email"],
        "identifiers": ["Email"],
        "date_fields": ["Timestamp", "Date", "When are you available to start?"],
        "mode": "candidate records; do not infer recruitment stage from free-text status",
    },
    "Employee Information": {
        "module": "Employee Information / Personnel",
        "tables": ["personnel", "profiles", "profile_details"],
        "required": ["Employee Number", "Full name", "Email"],
        "identifiers": ["Employee Number", "Email"],
        "date_fields": ["Start Date", "Date of Birth", "Timestamp"],
        "mode": "personnel candidate; profiles require a verified auth.users relationship",
    },
    "OJT Application Form": {
        "module": "OJT Applications",
        "tables": ["ojt_applications", "ojt_application_history"],
        "required": ["Full name", "Email", "School", "Course Taking"],
        "identifiers": ["Email"],
        "date_fields": ["Timestamp", "Date", "When is your target date to start?"],
        "mode": "application records; repeated applicants remain separate pending review",
    },
    "OJT Information Form": {
        "module": "OJT Personnel / Onboarding",
        "tables": ["ojt_masterlist", "ojt_onboarding_records", "ojt_onboarding_submissions"],
        "required": ["Name", "Email Address"],
        "identifiers": ["Email Address"],
        "date_fields": ["Timestamp", "Start Date"],
        "mode": "onboarding/profile candidate; duplicate headers are preserved by column position",
    },
    "Intern Master": {
        "module": "OJT Personnel / Masterlist",
        "tables": ["ojt_masterlist"],
        "required": ["Name", "Department", "Required Hours"],
        "identifiers": ["Email Address"],
        "date_fields": ["Start Date", "End Date"],
        "mode": "roster candidate; missing email means no dependable cross-system identity",
    },
    "Time Tracker": {
        "module": "Attendance / Time Tracking",
        "tables": ["attendance", "daily_reports"],
        "required": ["Timestamp", "Log"],
        "identifiers": ["Event ID"],
        "date_fields": ["Timestamp"],
        "mode": "event rows and rendered-hour summaries must be separated before import",
    },
    "Requirement List": {
        "module": "Requirements / Documents",
        "tables": ["profile_requirements", "ojt_onboarding_submissions", "requirements"],
        "required": ["Name", "Role", "Link of requirements"],
        "identifiers": [],
        "date_fields": ["Date"],
        "mode": "document references only; no file bytes or verified profile foreign key in this export",
    },
    "HR Summary": {
        "module": "HR reporting (derived; do not import as transactions)",
        "tables": [],
        "required": [],
        "identifiers": [],
        "date_fields": [],
        "mode": "derived totals/progress; retain as a reconciliation report, not a source of new records",
    },
    "Master List": {
        "module": "Personnel reconciliation (do not independently insert)",
        "tables": ["personnel"],
        "required": ["Full Name", "Employee Number"],
        "identifiers": ["Employee Number"],
        "date_fields": [],
        "mode": "sparse index; reconcile against Employee Information by employee number only",
    },
}
DATE_HEADER = re.compile(r"\b(date|timestamp|start|end)\b", re.IGNORECASE)
BUILTIN_DATE_FORMATS = set(range(14, 23)) | {45, 46, 47}
EXCEL_EPOCH = dt.datetime(1899, 12, 30)


class MigrationInputError(ValueError):
    pass


def _column_index(reference: str) -> int:
    letters = re.match(r"[A-Z]+", reference or "")
    if not letters:
        raise MigrationInputError(f"Invalid XLSX cell reference: {reference!r}")
    result = 0
    for char in letters.group(0):
        result = result * 26 + ord(char) - 64
    return result - 1


def _text(cell: ET.Element, shared_strings: list[str]) -> str:
    value = cell.find("a:v", NS)
    if cell.attrib.get("t") == "inlineStr":
        return "".join(node.text or "" for node in cell.findall(".//a:t", NS))
    if value is None or value.text is None:
        return ""
    raw = value.text
    if cell.attrib.get("t") == "s":
        try:
            return shared_strings[int(raw)]
        except (ValueError, IndexError):
            raise MigrationInputError("The workbook contains an invalid shared-string reference.")
    if cell.attrib.get("t") == "b":
        return "TRUE" if raw == "1" else "FALSE"
    return raw


def _date_style_ids(archive: zipfile.ZipFile) -> set[int]:
    if "xl/styles.xml" not in archive.namelist():
        return BUILTIN_DATE_FORMATS.copy()
    root = ET.fromstring(archive.read("xl/styles.xml"))
    custom = {}
    for item in root.findall("a:numFmts/a:numFmt", NS):
        code = item.attrib.get("formatCode", "").lower()
        if re.search(r"[yd]", code):
            custom[int(item.attrib["numFmtId"])] = True
    xfs = root.find("a:cellXfs", NS)
    if xfs is None:
        return BUILTIN_DATE_FORMATS.copy()
    return {
        index for index, item in enumerate(xfs)
        if int(item.attrib.get("numFmtId", "0")) in BUILTIN_DATE_FORMATS
        or custom.get(int(item.attrib.get("numFmtId", "0")), False)
    }


def read_xlsx(path: Path) -> dict[str, list[dict]]:
    try:
        archive = zipfile.ZipFile(path)
    except (OSError, zipfile.BadZipFile) as error:
        raise MigrationInputError("Input must be a readable .xlsx workbook.") from error
    with archive:
        if sum(item.file_size for item in archive.infolist()) > 250 * 1024 * 1024:
            raise MigrationInputError("The expanded workbook exceeds the 250 MiB safety limit.")
        if "xl/workbook.xml" not in archive.namelist() or "xl/_rels/workbook.xml.rels" not in archive.namelist():
            raise MigrationInputError("The XLSX workbook is missing its worksheet index.")
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        relationships = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        targets = {item.attrib["Id"]: item.attrib["Target"] for item in relationships}
        shared_strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            strings = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            shared_strings = [
                "".join(node.text or "" for node in item.findall(".//a:t", NS))
                for item in strings.findall("a:si", NS)
            ]
        date_styles = _date_style_ids(archive)
        result = {}
        for sheet in workbook.findall("a:sheets/a:sheet", NS):
            title = sheet.attrib["name"]
            target = targets.get(sheet.attrib.get(f"{{{NS['r']}}}id"))
            if not target:
                raise MigrationInputError(f"Worksheet {title!r} has no workbook relationship.")
            worksheet_path = target.lstrip("/")
            if not worksheet_path.startswith("xl/"):
                worksheet_path = posixpath.normpath(posixpath.join("xl", worksheet_path))
            root = ET.fromstring(archive.read(worksheet_path))
            parsed_rows = []
            max_column = 0
            for row in root.findall(".//a:sheetData/a:row", NS):
                values = {}
                styles = {}
                for cell in row.findall("a:c", NS):
                    index = _column_index(cell.attrib.get("r", ""))
                    max_column = max(max_column, index + 1)
                    values[index] = _text(cell, shared_strings)
                    styles[index] = int(cell.attrib.get("s", "0")) in date_styles
                if any(value.strip() for value in values.values()):
                    parsed_rows.append({
                        "row_number": int(row.attrib.get("r", "0")),
                        "values": values,
                        "date_styles": styles,
                    })
            result[title] = parsed_rows
        return result


def _header_labels(header_row: dict, width: int) -> list[str]:
    labels = []
    for index in range(width):
        label = header_row["values"].get(index, "").strip()
        labels.append(label or f"Unlabeled column {index + 1}")
    counts = Counter(label.casefold() for label in labels if not label.startswith("Unlabeled column "))
    return [
        f"{label} (column {index + 1})" if counts[label.casefold()] > 1 else label
        for index, label in enumerate(labels)
    ]


def _normalize_value(value: str, header: str, date_style: bool) -> tuple[str, str | None]:
    clean = value.strip()
    if not clean or not (date_style or DATE_HEADER.search(header)):
        return clean, None
    try:
        if re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", clean) and date_style:
            parsed = EXCEL_EPOCH + dt.timedelta(days=float(clean))
        else:
            candidate = clean.replace("Z", "+00:00")
            try:
                parsed = dt.datetime.fromisoformat(candidate)
            except ValueError:
                parsed_date = None
                for pattern in ("%m/%d/%Y", "%m/%d/%y", "%d/%m/%Y", "%b %d, %Y"):
                    try:
                        parsed_date = dt.datetime.strptime(clean, pattern)
                        break
                    except ValueError:
                        continue
                if parsed_date is None:
                    return clean, "Date could not be normalized unambiguously; original value retained."
                parsed = parsed_date
        if parsed.time() == dt.time():
            return parsed.date().isoformat(), None
        return parsed.isoformat(), None
    except (OverflowError, ValueError):
        return clean, "Date could not be normalized; original value retained."


def _normal_key(value: str) -> str:
    return value.strip().casefold()


def _reconciliation_candidates(row_values: dict[str, str], existing_index: list[dict]) -> tuple[str, str | None]:
    source_to_index = {
        "employee number": "employee_number",
        "email": "email",
        "email address": "email",
        "event id": "event_id",
    }
    matches = set()
    for source_field, index_field in source_to_index.items():
        value = row_values.get(source_field)
        if not value:
            continue
        needle = _normal_key(value)
        for existing in existing_index:
            existing_value = existing.get(index_field)
            if existing_value is not None and _normal_key(str(existing_value)) == needle and existing.get("id"):
                matches.add(str(existing["id"]))
    if not matches:
        return "unmatched", None
    if len(matches) > 1:
        return "ambiguous", None
    return "matched-candidate", next(iter(matches))


def build_migration(source_path: Path, header_rows: dict[str, int] | None = None,
                    existing_index: list[dict] | None = None) -> tuple[dict, dict]:
    sheets = read_xlsx(source_path)
    header_rows = header_rows or {}
    existing_index = existing_index or []
    not_found = [name for name in EXPECTED_SHEETS if name not in sheets]
    if not_found:
        raise MigrationInputError(f"Expected worksheet(s) missing: {', '.join(not_found)}")
    extra_sheets = [name for name in sheets if name not in EXPECTED_SHEETS and name not in EXCLUDED_SHEETS]
    selected_sheets = {name: sheets[name] for name in EXPECTED_SHEETS}
    report = {
        "workbook": source_path.name,
        "worksheetsAnalyzed": len(selected_sheets),
        "excludedWorksheetsPresent": [name for name in EXCLUDED_SHEETS if name in sheets],
        "unclassifiedWorksheetsPresent": extra_sheets,
        "databaseWritesPerformed": False,
        "databaseSchemaVerified": False,
        "sheets": [],
        "totals": {"records": 0, "sourceComplete": 0, "incomplete": 0, "duplicateCandidates": 0, "manualReview": 0},
        "manualReviewDefinition": "Incomplete required source fields, repeated reliable identifiers, unresolved identity, or an unverified destination schema/workflow.",
    }
    manifest = {
        "formatVersion": 1,
        "workbook": source_path.name,
        "databaseWritesPerformed": False,
        "databaseImportEnabled": False,
        "records": [],
    }
    for sheet_name in EXPECTED_SHEETS:
        rows = selected_sheets[sheet_name]
        rule = SHEET_RULES[sheet_name]
        header_number = header_rows.get(sheet_name, 1)
        header = next((row for row in rows if row["row_number"] == header_number), None)
        if not header:
            raise MigrationInputError(f"Worksheet {sheet_name!r} has no non-empty header row at row {header_number}.")
        width = max(header["values"].keys(), default=-1) + 1
        raw_headers = [header["values"].get(index, "") for index in range(width)]
        labels = _header_labels(header, width)
        lookup = {label.casefold(): index for index, label in enumerate(labels)}
        data_rows = [row for row in rows if row["row_number"] > header_number]
        key_indexes = [(field, lookup[field.casefold()]) for field in rule["identifiers"] if field.casefold() in lookup]
        required_indexes = [(field, lookup[field.casefold()]) for field in rule["required"] if field.casefold() in lookup]
        normalized_identity_values = defaultdict(list)
        row_entries = []
        for row in data_rows:
            raw = [row["values"].get(index, "") for index in range(width)]
            normalized = {}
            normalized_errors = []
            for index, label in enumerate(labels):
                value, error = _normalize_value(raw[index], label, row["date_styles"].get(index, False))
                normalized[label] = value
                if error:
                    normalized_errors.append({"field": label, "message": error})
            field_values = {label.casefold(): normalized[label] for label in labels}
            has_required = bool(required_indexes) and all(raw[index].strip() for _, index in required_indexes)
            identifier_values = {
                field: raw[index].strip()
                for field, index in key_indexes
                if raw[index].strip()
            }
            for field, value in identifier_values.items():
                normalized_identity_values[field].append((row["row_number"], _normal_key(value)))
            row_entries.append({
                "row": row,
                "raw": raw,
                "normalized": normalized,
                "errors": normalized_errors,
                "field_values": field_values,
                "has_required": has_required or not rule["required"],
                "identifier_values": identifier_values,
            })
        duplicate_rows = set()
        duplicate_extras = set()
        duplicates_by_field = {}
        for field in rule["identifiers"]:
            counts = Counter(value for _, value in normalized_identity_values[field])
            repeated_values = {value for value, count in counts.items() if count > 1}
            involved = {row_number for row_number, value in normalized_identity_values[field] if value in repeated_values}
            seen = set()
            extras = set()
            for row_number, value in normalized_identity_values[field]:
                if value in repeated_values and value in seen:
                    extras.add(row_number)
                seen.add(value)
            duplicate_rows.update(involved)
            duplicate_extras.update(extras)
            duplicates_by_field[field] = len(extras)
        summary_only = not rule["tables"]
        complete_count = sum(entry["has_required"] for entry in row_entries)
        incomplete_count = len(row_entries) - complete_count
        manual_review_count = 0 if summary_only else len(row_entries)
        totals = report["totals"]
        totals["records"] += len(row_entries)
        totals["sourceComplete"] += complete_count
        totals["incomplete"] += incomplete_count
        totals["duplicateCandidates"] += len(duplicate_extras)
        totals["manualReview"] += manual_review_count
        sheet_report = {
            "worksheet": sheet_name,
            "headerRow": header_number,
            "records": len(row_entries),
            "headers": labels,
            "recommendedModule": rule["module"],
            "candidateTablesNotVerified": rule["tables"],
            "sourceComplete": complete_count,
            "incomplete": incomplete_count,
            "duplicateCandidates": len(duplicate_extras),
            "duplicatesByIdentifierRows": duplicates_by_field,
            "rowsMissingAllReliableIdentifiers": sum(not entry["identifier_values"] for entry in row_entries),
            "manualReview": manual_review_count,
            "importPolicy": rule["mode"],
        }
        report["sheets"].append(sheet_report)
        for entry in row_entries:
            row_number = entry["row"]["row_number"]
            source_digest = hashlib.sha256(json.dumps(entry["raw"], ensure_ascii=False, separators=(",", ":")).encode("utf-8")).hexdigest()
            identity_digest = hashlib.sha256(json.dumps(entry["identifier_values"], sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
            identity_resolved = bool(entry["identifier_values"])
            duplicate = row_number in duplicate_rows
            stable_material = f"{source_path.stem}\0{sheet_name}\0{identity_digest if identity_resolved else row_number}\0{source_digest}"
            if not identity_resolved or duplicate:
                stable_material += f"\0row:{row_number}"
            source_record_key = hashlib.sha256(stable_material.encode("utf-8")).hexdigest()
            match_status, matched_record_id = _reconciliation_candidates(entry["field_values"], existing_index)
            reasons = []
            if not entry["has_required"]:
                reasons.append("incomplete-required-source-fields")
            if duplicate:
                reasons.append("duplicate-reliable-source-identifier")
            if not identity_resolved:
                reasons.append("no-reliable-source-identifier")
            if match_status == "ambiguous":
                reasons.append("existing-record-match-ambiguous")
            if not rule["tables"]:
                reasons.append("derived-report-not-an-import-destination")
            else:
                reasons.append("destination-schema-and-workflow-unverified")
            manifest["records"].append({
                "sourceRecordKey": source_record_key,
                "worksheet": sheet_name,
                "sourceRowNumber": row_number,
                "sourceIdentifiers": entry["identifier_values"],
                "identityResolved": identity_resolved,
                "duplicateCandidate": duplicate,
                "matchStatus": match_status,
                "matchedExistingRecordId": matched_record_id,
                "reviewReasons": reasons,
                "destinationTablesCandidateOnly": rule["tables"],
                "destinationPayload": None,
                "sourceHeaders": labels,
                "rawSourceHeaders": raw_headers,
                "sourceValues": entry["raw"],
                "normalizedValues": entry["normalized"],
                "normalizationWarnings": entry["errors"],
                "sourceComplete": entry["has_required"],
                "databaseWriteEnabled": False,
            })
    return report, manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze the cleaned MThryve XLSX export without database writes.")
    parser.add_argument("--input", required=True, type=Path, help="Local .xlsx export of MThryve_Migration_Ready_Cleaned.")
    parser.add_argument("--header-rows", type=Path, help="Optional JSON object mapping worksheet names to header row numbers.")
    parser.add_argument("--existing-index", type=Path, help="Optional local JSON array of records with id and reliable identifier fields.")
    parser.add_argument("--report", type=Path, help="Write the PII-free summary report to this path (otherwise stdout).")
    parser.add_argument("--manifest", type=Path, help="Write a PII-bearing review manifest; do not send it to a database.")
    args = parser.parse_args()
    try:
        header_rows = json.loads(args.header_rows.read_text(encoding="utf-8")) if args.header_rows else {}
        if not isinstance(header_rows, dict) or any(not isinstance(value, int) or value < 1 for value in header_rows.values()):
            raise MigrationInputError("Header row configuration must map worksheet names to positive integers.")
        existing_index = json.loads(args.existing_index.read_text(encoding="utf-8")) if args.existing_index else []
        if not isinstance(existing_index, list) or any(not isinstance(item, dict) for item in existing_index):
            raise MigrationInputError("Existing identity index must be a JSON array of objects.")
        report, manifest = build_migration(args.input, header_rows, existing_index)
        report_json = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        if args.report:
            args.report.write_text(report_json, encoding="utf-8")
        else:
            sys.stdout.write(report_json)
        if args.manifest:
            args.manifest.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except (MigrationInputError, OSError, json.JSONDecodeError, ET.ParseError, KeyError) as error:
        print(f"Migration preflight failed: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
