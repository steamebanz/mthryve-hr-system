import tempfile
import unittest
import zipfile
from pathlib import Path

from prepare_migration import EXPECTED_SHEETS, build_migration


def _column_name(index):
    value = index + 1
    result = ""
    while value:
        value, remainder = divmod(value - 1, 26)
        result = chr(65 + remainder) + result
    return result


def _worksheet_xml(rows):
    xml_rows = []
    for row_number, values in rows:
        cells = []
        for index, value in enumerate(values):
            if value is None:
                continue
            text = str(value).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            cells.append(f'<c r="{_column_name(index)}{row_number}" t="inlineStr"><is><t>{text}</t></is></c>')
        xml_rows.append(f'<row r="{row_number}">{"".join(cells)}</row>')
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(xml_rows)}</sheetData></worksheet>'
    )


def _fixture(path):
    rows_by_sheet = {
        "Application Form": [
            ["Full name", "Email"], ["Same Name", "matched@example.test"],
            ["Same Name", "matched@example.test"],
        ],
        "Employee Information": [
            ["Employee Number", "Full name", "Email"], ["E-001", "Person", "staff@example.test"],
        ],
        "OJT Application Form": [
            ["Full name", "Email", "School", "Course Taking"], ["Applicant", "ojt@example.test", "School", "Course"],
        ],
        "OJT Information Form": [
            ["Name", "Email Address", "Phone number", "Phone Number"], ["Intern", "intern@example.test", "111", "222"],
        ],
        "Intern Master": [
            ["Name", "Department", "Required Hours", "Email Address"], ["Intern", "Creative", "450", ""],
        ],
        "Time Tracker": [
            ["Timestamp", "Log", "Event ID"], ["2026-04-03T09:00:00", "Time In", ""],
        ],
        "Requirement List": [
            ["Name", "Role", "Link of requirements"], ["Intern", "OJT", "https://example.test/document"],
        ],
        "HR Summary": [
            ["Intern", "Department", "Rendered Hours"], ["Intern", "Creative", "120"],
        ],
        "Master List": [
            ["Full Name", "Department", "Employee Number"], ["Person", "Creative", "E-001"],
        ],
    }
    workbook = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
        + "".join(f'<sheet name="{name}" sheetId="{i}" r:id="rId{i}"/>' for i, name in enumerate(EXPECTED_SHEETS, 1))
        + "</sheets></workbook>"
    )
    relationships = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + "".join(
            f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
            f'Target="worksheets/sheet{i}.xml"/>'
            for i in range(1, len(EXPECTED_SHEETS) + 1)
        )
        + "</Relationships>"
    )
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", relationships)
        for i, sheet_name in enumerate(EXPECTED_SHEETS, 1):
            archive.writestr(f"xl/worksheets/sheet{i}.xml", _worksheet_xml([(1, rows_by_sheet[sheet_name][0]), *[(n + 2, row) for n, row in enumerate(rows_by_sheet[sheet_name][1:])]]))


class PrepareMigrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.workbook = Path(self.temp.name) / "migration.xlsx"
        _fixture(self.workbook)

    def tearDown(self):
        self.temp.cleanup()

    def test_builds_pii_free_counts_and_preserves_duplicate_columns_and_raw_values(self):
        report, manifest = build_migration(
            self.workbook,
            existing_index=[{"id": "existing-application", "email": "matched@example.test"}],
        )
        self.assertEqual(report["worksheetsAnalyzed"], 9)
        self.assertEqual(report["totals"]["records"], 10)
        self.assertFalse(report["databaseWritesPerformed"])
        self.assertFalse(manifest["databaseImportEnabled"])
        self.assertTrue(all(record["databaseWriteEnabled"] is False for record in manifest["records"]))
        self.assertTrue(all(record["destinationPayload"] is None for record in manifest["records"]))

        application = [record for record in manifest["records"] if record["worksheet"] == "Application Form"]
        self.assertEqual(sum(record["duplicateCandidate"] for record in application), 2)
        self.assertEqual(application[0]["matchStatus"], "matched-candidate")
        self.assertEqual(application[0]["matchedExistingRecordId"], "existing-application")
        self.assertIn("Same Name", application[0]["sourceValues"])

        ojt_info = next(item for item in report["sheets"] if item["worksheet"] == "OJT Information Form")
        self.assertIn("Phone number (column 3)", ojt_info["headers"])
        self.assertIn("Phone Number (column 4)", ojt_info["headers"])

    def test_existing_record_reconciliation_uses_identifiers_not_names(self):
        index = [{"id": "person-db-1", "employee_number": "E-001"}]
        _, manifest = build_migration(self.workbook, existing_index=index)
        master = next(record for record in manifest["records"] if record["worksheet"] == "Master List")
        self.assertEqual(master["matchStatus"], "matched-candidate")
        self.assertEqual(master["matchedExistingRecordId"], "person-db-1")

        name_only_index = [{"id": "wrong-person", "full_name": "Person"}]
        _, name_only_manifest = build_migration(self.workbook, existing_index=name_only_index)
        name_only_master = next(record for record in name_only_manifest["records"] if record["worksheet"] == "Master List")
        self.assertEqual(name_only_master["matchStatus"], "unmatched")
        self.assertIsNone(name_only_master["matchedExistingRecordId"])

    def test_sheet_specific_header_row_excludes_rows_above_headers(self):
        _, manifest = build_migration(self.workbook, header_rows={"Master List": 2})
        master_records = [record for record in manifest["records"] if record["worksheet"] == "Master List"]
        self.assertEqual(master_records, [])


if __name__ == "__main__":
    unittest.main()
