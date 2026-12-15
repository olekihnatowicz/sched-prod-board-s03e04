import { ack, fetchIncidents } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const error = document.querySelector('[data-testid="error"]');
const panel = document.querySelector('[data-testid="incident-panel"]');
const panelTitle = panel.querySelector('h2');
const panelDescription = panel.querySelector('.panel-description');
const panelTime = panel.querySelector('time');
const panelStatus = panel.querySelector('.panel-status');
const panelAck = panel.querySelector('[data-testid="panel-ack"]');
const acked = new Set();
const pending = new Set();
const rowById = new Map();
let currentIncidents = [];
let selectedIncident = null;
let loaded = false;
let refreshing = false;

const timeFormat = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
});

function renderPanel() {
  panel.hidden = !selectedIncident;
  if (!selectedIncident) return;
  const incident = currentIncidents.find((item) => item.id === selectedIncident.id) || selectedIncident;
  selectedIncident = incident;
  panelTitle.textContent = `Incident ${incident.id}`;
  panelDescription.textContent = `${incident.severity} · ${incident.service} · ${incident.region} · ${incident.summary}`;
  panelTime.dateTime = incident.openedAt;
  panelTime.textContent = timeFormat.format(new Date(incident.openedAt));
  panelStatus.textContent = acked.has(incident.id) ? 'Acked' : pending.has(incident.id) ? 'Acknowledging…' : '';
  panelAck.hidden = acked.has(incident.id);
  panelAck.disabled = pending.has(incident.id);
}

function createRow(incident) {
  const row = document.createElement('li');
  row.dataset.testid = 'incident-row';
  row.dataset.id = incident.id;
  row.className = 'row';

  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'row-open';
  open.addEventListener('click', () => {
    selectedIncident = currentIncidents.find((item) => item.id === incident.id) || incident;
    renderPanel();
    (panelAck.hidden ? panel.querySelector('.panel-close') : panelAck).focus();
  });

  const id = document.createElement('span');
  id.className = 'id';
  const severity = document.createElement('span');
  severity.className = 'sev';
  const description = document.createElement('span');
  description.className = 'what';
  const time = document.createElement('time');
  const action = document.createElement('span');
  action.className = 'action';
  open.append(id, severity, description, time, action);
  row.append(open);
  return { row, open, id, severity, description, time, action };
}

function render(incidents) {
  currentIncidents = incidents;
  const seen = new Set();
  incidents.forEach((incident, index) => {
    seen.add(incident.id);
    let entry = rowById.get(incident.id);
    if (!entry) {
      entry = createRow(incident);
      rowById.set(incident.id, entry);
    }
    const { row, open, id, severity, description, time, action } = entry;
    row.className = 'row';
    row.classList.add(incident.severity === 'sev1' ? 'sev1' : incident.severity === 'sev2' ? 'sev2' : 'sev3');
    open.setAttribute('aria-label', `Open incident ${incident.id}: ${incident.summary}`);
    id.textContent = incident.id;
    severity.textContent = incident.severity;
    description.textContent = `${incident.service} · ${incident.region} · ${incident.summary}`;
    time.dateTime = incident.openedAt;
    time.textContent = timeFormat.format(new Date(incident.openedAt));
    if (acked.has(incident.id)) {
      action.dataset.testid = 'acked';
      action.textContent = 'Acked';
    } else {
      delete action.dataset.testid;
      action.textContent = 'Open';
    }
    // Insert only a new or genuinely reordered row; ordinary polls keep nodes in place.
    if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
  });
  for (const [id, entry] of rowById) {
    if (seen.has(id)) continue;
    entry.row.remove();
    rowById.delete(id);
  }
  empty.hidden = incidents.length > 0;
  renderPanel();
}

panel.querySelector('.panel-close').addEventListener('click', () => {
  const id = selectedIncident?.id;
  selectedIncident = null;
  renderPanel();
  list.querySelector(`[data-id="${id}"] .row-open`)?.focus();
});

panelAck.addEventListener('click', async () => {
  // Hold the ID chosen in the panel even if a refresh moves the list meanwhile.
  const id = selectedIncident?.id;
  if (!id || pending.has(id) || acked.has(id)) return;
  pending.add(id);
  renderPanel();
  try {
    const reply = await ack(id);
    if (reply.id !== id) throw new Error(`Ack returned ${reply.id} instead of ${id}`);
    acked.add(id);
    render(currentIncidents);
    error.hidden = true;
  } catch (reason) {
    error.textContent = `Ack failed: ${reason.message}`;
    error.hidden = false;
  } finally {
    pending.delete(id);
    renderPanel();
  }
});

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
