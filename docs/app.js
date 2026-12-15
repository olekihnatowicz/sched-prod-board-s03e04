import { ack, fetchIncidents } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const error = document.querySelector('[data-testid="error"]');
const acked = new Set();
const pending = new Set();
let loaded = false;
let refreshing = false;

const timeFormat = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
});

function render(incidents) {
  const rows = incidents.map((incident) => {
    const row = document.createElement('li');
    row.dataset.testid = 'incident-row';
    row.dataset.id = incident.id;
    row.className = 'row';
    row.classList.add(incident.severity === 'sev1' ? 'sev1' : incident.severity === 'sev2' ? 'sev2' : 'sev3');

    const id = document.createElement('span');
    id.className = 'id';
    id.textContent = incident.id;

    const severity = document.createElement('span');
    severity.className = 'sev';
    severity.textContent = incident.severity;

    const description = document.createElement('span');
    description.className = 'what';
    description.textContent = `${incident.service} · ${incident.region} · ${incident.summary}`;

    const time = document.createElement('time');
    time.dateTime = incident.openedAt;
    time.textContent = timeFormat.format(new Date(incident.openedAt));

    const action = document.createElement('span');
    action.className = 'action';
    if (acked.has(incident.id)) {
      action.dataset.testid = 'acked';
      action.textContent = 'Acked';
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = 'ack';
      button.textContent = pending.has(incident.id) ? 'Acking…' : 'Ack';
      button.disabled = pending.has(incident.id);
      button.addEventListener('click', async () => {
        if (pending.has(incident.id)) return;
        pending.add(incident.id);
        button.disabled = true;
        button.textContent = 'Acking…';
        try {
          await ack(incident.id);
          acked.add(incident.id);
          action.dataset.testid = 'acked';
          action.textContent = 'Acked';
          error.hidden = true;
        } catch (reason) {
          error.textContent = `Ack failed: ${reason.message}`;
          error.hidden = false;
          button.disabled = false;
          button.textContent = 'Ack';
        } finally {
          pending.delete(incident.id);
        }
      });
      action.append(button);
    }

    row.append(id, severity, description, time, action);
    return row;
  });

  list.replaceChildren(...rows);
  empty.hidden = rows.length > 0;
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const page = await fetchIncidents();
    render(page.incidents);
    loaded = true;
    loader.hidden = true;
    error.hidden = true;
  } catch (reason) {
    error.textContent = `Could not load incidents: ${reason.message}`;
    error.hidden = false;
    loader.hidden = loaded;
  } finally {
    refreshing = false;
  }
}

refresh();
setInterval(refresh, 2000);
