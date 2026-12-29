const demoUrl = new URL(location.href);
const page = document.querySelector('#pageContent');

async function start() {
  if (demoUrl.searchParams.get('demo') === '1') {
    await import('./app.js');
    return;
  }

  let response;
  try {
    response = await fetch('/api/inbound/configuration', { cache: 'no-store', credentials: 'same-origin' });
  } catch {
    showUnavailable();
    return;
  }
  if (!response.ok) {
    showUnavailable();
    return;
  }

  let configuration;
  try { configuration = await response.json(); }
  catch {
    showUnavailable();
    return;
  }

  if (!configuration.authConfigured) {
    await import('./app.js');
    return;
  }
  window.__dataBridgeConfiguration = configuration;
  await import('./live-app.js');
}

function showUnavailable() {
  const pill = document.querySelector('.demo-pill');
  pill.textContent = 'API UNAVAILABLE';
  document.querySelector('.environment-heading').textContent = 'SERVICE UNAVAILABLE';
  document.querySelector('.environment-card p').textContent = 'No local or demo data was substituted for the unavailable service.';
  document.querySelector('.sidebar-footer strong').textContent = 'Service status';
  document.querySelector('.sidebar-footer small').textContent = 'Unavailable';
  document.querySelector('.app-footer').textContent = 'MThryve Data Bridge · API unavailable · no demo data loaded';
  page.innerHTML = `<section class="empty-state"><span class="empty-illustration">!</span><h1>Data Bridge service unavailable</h1><p>The API configuration could not be verified. No local or demo data was substituted.</p><a class="button button-secondary" href="?demo=1#/overview">Open the clearly labeled demo workspace</a></section>`;
}

start().catch(() => showUnavailable());
