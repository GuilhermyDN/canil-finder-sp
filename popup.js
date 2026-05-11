const QUERIES_GERAL = [
  "canil SP", "filhotes golden SP", "criador shih tzu SP",
  "canil bulldog SP", "filhotes labrador SP", "canil poodle SP",
];
const QUERIES_LOCAL = [
  "canil Pinheiros SP", "canil Lapa SP", "canil Vila Madalena SP",
  "canil Perdizes SP", "canil Higienópolis SP", "canil Centro SP",
];
const LOCAL_TERMS = [
  'pinheiros','lapa','vila madalena','perdizes','higienópolis','higienopolis',
  'centro','zona oeste','barra funda','pompeia','sumaré','pacaembu',
  'santa cecília','consolação','republica','sp','são paulo'
];

let activeQ = new Set([...QUERIES_GERAL, ...QUERIES_LOCAL]);
let allLeads = [];
let currentTab = 'all';
let igTabId = null;
let toastTimer = null;

// --- Tags ---
function buildTags(queries, containerId, isLocal) {
  const wrap = document.getElementById(containerId);
  queries.forEach(q => {
    const t = document.createElement('span');
    t.className = 'tag' + (isLocal ? ' local' : '') + ' on';
    t.textContent = q;
    t.onclick = () => {
      activeQ.has(q) ? (activeQ.delete(q), t.classList.remove('on')) : (activeQ.add(q), t.classList.add('on'));
    };
    wrap.appendChild(t);
  });
}
buildTags(QUERIES_GERAL, 'tags-geral', false);
buildTags(QUERIES_LOCAL, 'tags-local', true);

// --- Verifica se Instagram está aberto ---
function checkInstagramTab(cb) {
  chrome.tabs.query({ url: 'https://www.instagram.com/*' }, tabs => {
    if (tabs.length > 0) {
      igTabId = tabs[0].id;
      cb(true);
    } else {
      igTabId = null;
      cb(false);
    }
  });
}

function renderActionBtn(hasIg) {
  const wrap = document.getElementById('btnWrap');
  wrap.innerHTML = '';
  if (hasIg) {
    const btn = document.createElement('button');
    btn.className = 'btn-run';
    btn.id = 'runBtn';
    btn.textContent = 'Buscar no Instagram';
    btn.onclick = startSearch;
    wrap.appendChild(btn);
  } else {
    const btn = document.createElement('button');
    btn.className = 'btn-need-ig';
    btn.textContent = 'Abrir Instagram primeiro →';
    btn.onclick = () => {
      chrome.tabs.create({ url: 'https://www.instagram.com/' }, tab => {
        igTabId = tab.id;
        setTimeout(() => checkAndRender(), 1500);
      });
    };
    wrap.appendChild(btn);
    setStatus('Abra o Instagram no Chrome para continuar.');
  }
}

function checkAndRender() {
  checkInstagramTab(hasIg => {
    const statusEl = document.getElementById('igStatus');
    statusEl.textContent = hasIg ? 'Instagram aberto' : 'Instagram fechado';
    statusEl.className = 'ig-status ' + (hasIg ? 'ok' : 'err');
    renderActionBtn(hasIg);
  });
}
checkAndRender();

// --- Busca ---
async function startSearch() {
  const queries = [...activeQ];
  if (!queries.length) { setStatus('Selecione ao menos um termo.'); return; }
  if (!igTabId) { checkAndRender(); return; }

  allLeads = [];
  document.getElementById('results').innerHTML = '';
  document.getElementById('resultsWrap').style.display = 'none';
  document.getElementById('runBtn').disabled = true;

  for (let i = 0; i < queries.length; i++) {
    const q = queries[i];
    const isLocal = QUERIES_LOCAL.includes(q);
    setStatus(`<span class="spinner"></span>"${q}" (${i + 1}/${queries.length})`);
    try {
      await runSearch(q, isLocal);
    } catch (e) {
      console.error(e);
    }
    await delay(400);
  }

  allLeads.sort((a, b) => (b.nearby ? 1 : 0) - (a.nearby ? 1 : 0) || b.followers - a.followers);
  renderAll();

  document.getElementById('countNear').textContent = allLeads.filter(l => l.nearby).length;
  document.getElementById('countTotal').textContent = allLeads.length;

  if (allLeads.length) {
    document.getElementById('resultsWrap').style.display = 'block';
    setStatus('');
  } else {
    setStatus('Nenhum perfil encontrado. Tente outros termos.');
  }
  document.getElementById('runBtn').disabled = false;
}

function runSearch(query, isLocal) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(igTabId, { type: 'SEARCH', query }, response => {
      if (chrome.runtime.lastError || !response) { resolve(); return; }
      const leads = response.leads || [];
      leads.forEach(lead => {
        if (allLeads.some(l => l.username === lead.username)) return;
        const combined = (lead.fullName + ' ' + lead.bio + ' ' + lead.username).toLowerCase();
        const nearby = isLocal || LOCAL_TERMS.some(t => combined.includes(t));
        allLeads.push({ ...lead, query, nearby });
      });
      resolve();
    });
  });
}

// --- Render ---
function renderAll() {
  const container = document.getElementById('results');
  container.innerHTML = '';
  const toShow = currentTab === 'near' ? allLeads.filter(l => l.nearby) : allLeads;

  if (!toShow.length) {
    container.innerHTML = '<div class="empty">Nenhum perfil aqui.</div>';
    return;
  }

  toShow.forEach((lead, i) => {
    const div = document.createElement('div');
    div.className = 'result-card' + (lead.nearby ? ' nearby' : '');
    const followers = lead.followers > 0 ? formatNum(lead.followers) + ' seguidores' : '';
    div.innerHTML = `
      <div class="result-info">
        <div class="result-name">${esc(lead.fullName || lead.username)}</div>
        <div class="result-handle">@${esc(lead.username)}</div>
        ${followers ? `<div class="result-meta">${followers}</div>` : ''}
        <div class="badges">
          ${lead.nearby ? '<span class="badge b-near">próximo</span>' : ''}
          ${lead.isVerified ? '<span class="badge b-ver">verificado</span>' : ''}
          <span class="badge ${lead.quality === 'alto' ? 'b-high' : 'b-mid'}">${lead.quality === 'alto' ? 'alto potencial' : 'médio'}</span>
        </div>
      </div>
      <button class="open-btn" data-url="${esc(lead.instagram)}" data-i="${i}">Abrir</button>
    `;
    div.querySelector('.open-btn').addEventListener('click', function () {
      const url = this.getAttribute('data-url');
      const msg = document.getElementById('msgText').value.trim();
      if (msg) navigator.clipboard.writeText(msg).then(() => showToast('Mensagem copiada — cole no DM'));
      chrome.tabs.create({ url });
      this.textContent = '✓';
      this.classList.add('done');
    });
    container.appendChild(div);
  });
}

function switchTab(tab) {
  currentTab = tab;
  document.getElementById('tab-all').classList.toggle('active', tab === 'all');
  document.getElementById('tab-near').classList.toggle('active', tab === 'near');
  renderAll();
}
document.getElementById('tab-all').onclick = () => switchTab('all');
document.getElementById('tab-near').onclick = () => switchTab('near');

document.getElementById('copyAllBtn').onclick = () => {
  const toShow = currentTab === 'near' ? allLeads.filter(l => l.nearby) : allLeads;
  navigator.clipboard.writeText(toShow.map(l => l.instagram).join('\n'))
    .then(() => showToast('Links copiados!'));
};

// --- Utils ---
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}
function setStatus(html) { document.getElementById('status').innerHTML = html; }
function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }
function formatNum(n) { return n >= 1000 ? (n / 1000).toFixed(1).replace('.0','') + 'k' : n; }

// Salva mensagem
chrome.storage.local.get('savedMsg', d => { if (d.savedMsg) document.getElementById('msgText').value = d.savedMsg; });
document.getElementById('msgText').addEventListener('input', () => {
  chrome.storage.local.set({ savedMsg: document.getElementById('msgText').value });
});
