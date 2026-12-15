// GANTI URL DI BAWAH INI DENGAN URL WEB APP GOOGLE APPS SCRIPT (/exec) ANDA
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbxwOgMo1bNgT9tS8H9A4oFE-1FsH0Mxq2SLReqnqAhjtOsJscOVKHN7ygYaxdK32O6b/exec';

var appState = {
  role: 'Suami',
  data: null,
  trxType: 'Keluar',
  chartInstance: null
};

async function callGasApi(payload) {
  if (!GAS_API_URL || GAS_API_URL.indexOf('http') !== 0) {
    throw new Error('URL Web App GAS belum diisi di app.js');
  }
  const response = await fetch(GAS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error('Gagal terhubung ke server (' + response.status + ')');
  }
  return await response.json();
}

window.addEventListener('DOMContentLoaded', function() {
  var today = new Date();
  var yyyy = today.getFullYear();
  var mm = String(today.getMonth() + 1).padStart(2, '0');
  var dd = String(today.getDate()).padStart(2, '0');

  document.getElementById('monthFilter').value = yyyy + '-' + mm;
  document.getElementById('trxTanggal').value = yyyy + '-' + mm + '-' + dd;

  var savedAuth = sessionStorage.getItem('kk_auth');
  var savedRole = sessionStorage.getItem('kk_role');
  if (savedAuth === 'true') {
    appState.role = savedRole || 'Suami';
    unlockApp();
  }
});

function selectRole(role, btn) {
  appState.role = role;
  document.querySelectorAll('.role-btn').forEach(function(b) { b.classList.remove('active'); });
  btn.classList.add('active');
}

async function handleLogin() {
  var pin = document.getElementById('pinInput').value;
  var errEl = document.getElementById('loginError');
  var btn = document.getElementById('btnLogin');

  if (!pin) {
    errEl.textContent = 'Masukkan PIN terlebih dahulu.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Memeriksa PIN...';
  errEl.textContent = '';

  try {
    var res = await callGasApi({ action: 'verifyPin', pin: pin });
    btn.disabled = false;
    btn.textContent = 'Masuk Aplikasi';
    if (res.valid) {
      sessionStorage.setItem('kk_auth', 'true');
      sessionStorage.setItem('kk_role', appState.role);
      unlockApp();
    } else {
      errEl.textContent = 'PIN salah! Silakan coba lagi.';
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Masuk Aplikasi';
    errEl.textContent = 'Terjadi kesalahan: ' + err.message;
  }
}

function unlockApp() {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appContainer').classList.remove('hidden');

  var icon = appState.role === 'Istri' ? '👩 ' : '👨 ';
  document.getElementById('activeUserBadge').textContent = icon + appState.role;
  document.getElementById('trxPencatat').value = appState.role;

  loadData();
}

function logoutApp() {
  sessionStorage.removeItem('kk_auth');
  document.getElementById('pinInput').value = '';
  document.getElementById('appContainer').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
}

async function loadData() {
  showLoader(true);
  var monthVal = document.getElementById('monthFilter').value;

  try {
    var res = await callGasApi({ action: 'getAppData', month: monthVal });
    showLoader(false);
    appState.data = res;
    renderAll();
  } catch (err) {
    showLoader(false);
    showToast('Gagal memuat data: ' + err.message);
  }
}

function renderAll() {
  var d = appState.data;
  if (!d) return;

  document.getElementById('headerTitle').textContent = d.settings.NAMA_KELUARGA || 'Keuangan Keluarga';
  document.getElementById('totalSaldoText').textContent = formatRp(d.summary.totalSaldo);
  document.getElementById('totalMasukText').textContent = formatRp(d.summary.totalMasuk);
  document.getElementById('totalKeluarText').textContent = formatRp(d.summary.totalKeluar);

  var walletHtml = '';
  var walletOpts = '';
  d.wallets.forEach(function(w) {
    walletHtml += '<div class="wallet-item">' +
      '<div class="wallet-top"><span>' + w.ikon + '</span><span>' + escapeHtml(w.nama) + '</span></div>' +
      '<div class="wallet-bal">' + formatRp(w.saldo) + '</div>' +
    '</div>';
    walletOpts += '<option value="' + escapeHtml(w.nama) + '">' + w.ikon + ' ' + escapeHtml(w.nama) + ' (' + formatRp(w.saldo) + ')</option>';
  });
  document.getElementById('walletGrid').innerHTML = walletHtml;
  document.getElementById('trxDompetAsal').innerHTML = walletOpts;
  document.getElementById('trxDompetTujuan').innerHTML = walletOpts;

  var targetNama = d.settings.TARGET_TABUNGAN_NAMA || 'Dana Darurat Keluarga';
  var targetNominal = Number(d.settings.TARGET_TABUNGAN_NOMINAL) || 20000000;
  var currentTabungan = d.summary.saldoTabungan;
  var pctGoal = targetNominal > 0 ? Math.min(100, Math.round((currentTabungan / targetNominal) * 100)) : 0;

  document.getElementById('goalNameText').textContent = targetNama;
  document.getElementById('goalPercentText').textContent = pctGoal + '%';
  document.getElementById('goalProgressBar').style.width = pctGoal + '%';
  document.getElementById('goalCurrentText').textContent = 'Terkumpul: ' + formatRp(currentTabungan);
  document.getElementById('goalTargetText').textContent = 'Target: ' + formatRp(targetNominal);

  populateCategoryDropdown();
  renderBudgetList();
  renderExpenseChart();
  renderRecentTransactions();
  renderHistoryList();
  fillSettingsForm();
}

function setTrxType(type, btn) {
  appState.trxType = type;
  document.querySelectorAll('.type-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btn) {
    btn.classList.add('active');
  } else {
    var targetBtn = document.querySelector('.type-btn[data-type="' + type + '"]');
    if (targetBtn) targetBtn.classList.add('active');
  }

  var grpTujuan = document.getElementById('groupDompetTujuan');
  var grpKat = document.getElementById('groupKategori');
  var lblAsal = document.getElementById('labelDompetAsal');

  if (type === 'Transfer') {
    grpTujuan.classList.remove('hidden');
    grpKat.classList.add('hidden');
    lblAsal.textContent = 'Dari Dompet Asal';
  } else if (type === 'Masuk') {
    grpTujuan.classList.add('hidden');
    grpKat.classList.remove('hidden');
    lblAsal.textContent = 'Masuk ke Dompet';
    populateCategoryDropdown();
  } else {
    grpTujuan.classList.add('hidden');
    grpKat.classList.remove('hidden');
    lblAsal.textContent = 'Keluar dari Dompet';
    populateCategoryDropdown();
  }
}

function populateCategoryDropdown() {
  if (!appState.data) return;
  var cats = appState.data.categories;
  var html = '';
  var editHtml = '<option value="">-- Buat Kategori Baru --</option>';

  cats.forEach(function(c) {
    if (c.tipe === appState.trxType) {
      html += '<option value="' + escapeHtml(c.nama) + '">' + escapeHtml(c.nama) + '</option>';
    }
    editHtml += '<option value="' + c.id + '">[' + c.tipe + '] ' + escapeHtml(c.nama) + '</option>';
  });

  document.getElementById('trxKategori').innerHTML = html;
  document.getElementById('editKatSelect').innerHTML = editHtml;
}

function openAddTab() {
  resetTrxForm();
  switchTab('add');
}

function resetTrxForm() {
  document.getElementById('trxId').value = '';
  document.getElementById('trxFormTitle').textContent = 'Catat Transaksi Baru';
  document.getElementById('btnSaveTrx').textContent = 'Simpan Transaksi';
  document.getElementById('btnCancelEdit').classList.add('hidden');

  document.getElementById('trxNominal').value = '';
  document.getElementById('trxCatatan').value = '';

  var today = new Date();
  var yyyy = today.getFullYear();
  var mm = String(today.getMonth() + 1).padStart(2, '0');
  var dd = String(today.getDate()).padStart(2, '0');
  document.getElementById('trxTanggal').value = yyyy + '-' + mm + '-' + dd;
  document.getElementById('trxPencatat').value = appState.role;

  setTrxType('Keluar');
}

function editTransaction(trxId) {
  if (!appState.data || !appState.data.transactions) return;
  var trx = appState.data.transactions.find(function(item) { return item.id === trxId; });
  if (!trx) {
    showToast('Data transaksi tidak ditemukan.');
    return;
  }

  document.getElementById('trxId').value = trx.id;
  document.getElementById('trxFormTitle').textContent = 'Edit Transaksi';
  document.getElementById('btnSaveTrx').textContent = 'Simpan Perubahan';
  document.getElementById('btnCancelEdit').classList.remove('hidden');

  setTrxType(trx.tipe);

  document.getElementById('trxNominal').value = formatNumberOnly(trx.nominal);
  document.getElementById('trxTanggal').value = trx.tanggal;
  document.getElementById('trxPencatat').value = trx.pencatat;
  document.getElementById('trxDompetAsal').value = trx.dompetAsal;

  if (trx.tipe === 'Transfer') {
    document.getElementById('trxDompetTujuan').value = trx.dompetTujuan;
  } else {
    document.getElementById('trxKategori').value = trx.kategori;
  }

  document.getElementById('trxCatatan').value = trx.catatan || '';

  switchTab('add');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelEditTransaction() {
  resetTrxForm();
  switchTab('history');
}

async function submitTransaction(e) {
  e.preventDefault();
  var editId = document.getElementById('trxId').value;
  var rawNominal = document.getElementById('trxNominal').value.replace(/\D/g, '');
  var nominal = Number(rawNominal);

  if (!nominal || nominal <= 0) {
    showToast('Masukkan nominal yang valid!');
    return;
  }

  var payload = {
    id: editId,
    tipe: appState.trxType,
    nominal: nominal,
    tanggal: document.getElementById('trxTanggal').value,
    pencatat: document.getElementById('trxPencatat').value,
    dompetAsal: document.getElementById('trxDompetAsal').value,
    dompetTujuan: document.getElementById('trxDompetTujuan').value,
    kategori: document.getElementById('trxKategori').value,
    catatan: document.getElementById('trxCatatan').value
  };

  var btn = document.getElementById('btnSaveTrx');
  btn.disabled = true;
  btn.textContent = editId ? 'Menyimpan Perubahan...' : 'Menyimpan...';

  try {
    var actionName = editId ? 'updateTransaction' : 'saveTransaction';
    var res = await callGasApi({ action: actionName, payload: payload });
    btn.disabled = false;
    if (res.success) {
      showToast(res.message);
      resetTrxForm();
      switchTab(editId ? 'history' : 'dashboard');
      loadData();
    } else {
      btn.textContent = editId ? 'Simpan Perubahan' : 'Simpan Transaksi';
      showToast(res.message);
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = editId ? 'Simpan Perubahan' : 'Simpan Transaksi';
    showToast('Error: ' + err.message);
  }
}

function renderBudgetList() {
  var cats = appState.data.categories.filter(function(c) { return c.tipe === 'Keluar'; });
  var html = '';

  cats.forEach(function(c) {
    var pct = c.limit > 0 ? Math.round((c.terpakai / c.limit) * 100) : 0;
    var barWidth = Math.min(100, pct);
    var statusClass = 'emerald';
    if (pct >= 100) statusClass = 'danger';
    else if (pct >= 75) statusClass = 'warning';

    var sisa = c.limit - c.terpakai;
    var sisaText = sisa >= 0 ? 'Sisa ' + formatRp(sisa) : 'Over ' + formatRp(Math.abs(sisa));

    html += '<div class="budget-item">' +
      '<div class="budget-top"><span>' + escapeHtml(c.nama) + '</span><span>' + pct + '%</span></div>' +
      '<div class="progress-track"><div class="progress-fill ' + statusClass + '" style="width:' + barWidth + '%"></div></div>' +
      '<div class="budget-sub"><span>Terpakai: ' + formatRp(c.terpakai) + '</span><span>Limit: ' + formatRp(c.limit) + ' (' + sisaText + ')</span></div>' +
    '</div>';
  });

  document.getElementById('budgetList').innerHTML = html || '<p class="empty-state">Belum ada kategori anggaran.</p>';
}

function renderExpenseChart() {
  var cats = appState.data.categories.filter(function(c) { return c.tipe === 'Keluar' && c.terpakai > 0; });
  var canvas = document.getElementById('expenseChart');
  var emptyMsg = document.getElementById('emptyChartMsg');

  if (appState.chartInstance) {
    appState.chartInstance.destroy();
  }

  if (cats.length === 0) {
    canvas.classList.add('hidden');
    emptyMsg.classList.remove('hidden');
    return;
  }

  canvas.classList.remove('hidden');
  emptyMsg.classList.add('hidden');

  var labels = cats.map(function(c) { return c.nama; });
  var values = cats.map(function(c) { return c.terpakai; });
  var colors = cats.map(function(c) { return c.warna; });

  appState.chartInstance = new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } }
      },
      cutout: '62%'
    }
  });
}

function buildTrxCard(t, allowActions) {
  var sign = t.tipe === 'Masuk' ? '+' : (t.tipe === 'Keluar' ? '-' : '⇄');
  var dompetInfo = t.tipe === 'Transfer'
    ? (t.dompetAsal + ' → ' + t.dompetTujuan)
    : t.dompetAsal;
  var title = t.catatan ? t.catatan : t.kategori;

  var actionBtns = allowActions
    ? '<div class="trx-actions">' +
        '<button class="btn-edit-trx" onclick="editTransaction(\'' + t.id + '\')">Edit</button>' +
        '<button class="btn-del-trx" onclick="handleDeleteTrx(\'' + t.id + '\')">Hapus</button>' +
      '</div>'
    : '';

  return '<div class="trx-item">' +
    '<div class="trx-left">' +
      '<div class="trx-badge ' + t.tipe + '">' + sign + '</div>' +
      '<div class="trx-info">' +
        '<h4>' + escapeHtml(title) + '</h4>' +
        '<div class="trx-meta">' + t.tanggal + ' • ' + escapeHtml(t.kategori) + ' • ' + escapeHtml(dompetInfo) + ' (' + escapeHtml(t.pencatat) + ')</div>' +
      '</div>' +
    '</div>' +
    '<div class="trx-right">' +
      '<span class="trx-amount ' + t.tipe + '">' + (t.tipe === 'Masuk' ? '+' : (t.tipe === 'Keluar' ? '-' : '')) + formatRp(t.nominal) + '</span>' +
      actionBtns +
    '</div>' +
  '</div>';
}

function renderRecentTransactions() {
  var list = appState.data.transactions.slice(0, 5);
  var html = list.map(function(t) { return buildTrxCard(t, false); }).join('');
  document.getElementById('recentTransactionsList').innerHTML = html || '<p class="empty-state">Belum ada transaksi di bulan ini.</p>';
}

function resetHistoryDateFilter() {
  document.getElementById('filterStartDate').value = '';
  document.getElementById('filterEndDate').value = '';
  renderHistoryList();
}

function renderHistoryList() {
  if (!appState.data) return;
  var keyword = document.getElementById('searchTrx').value.toLowerCase();
  var tipeFilter = document.getElementById('filterTipeTrx').value;
  var startDate = document.getElementById('filterStartDate').value;
  var endDate = document.getElementById('filterEndDate').value;

  var filtered = appState.data.transactions.filter(function(t) {
    var matchTipe = tipeFilter === 'ALL' || t.tipe === tipeFilter;
    var matchText = t.kategori.toLowerCase().indexOf(keyword) !== -1 ||
                    t.catatan.toLowerCase().indexOf(keyword) !== -1 ||
                    t.dompetAsal.toLowerCase().indexOf(keyword) !== -1;
    var matchStart = !startDate || t.tanggal >= startDate;
    var matchEnd = !endDate || t.tanggal <= endDate;
    return matchTipe && matchText && matchStart && matchEnd;
  });

  var totalNominal = 0;
  filtered.forEach(function(t) {
    if (tipeFilter === 'ALL') {
      if (t.tipe === 'Masuk') totalNominal += Number(t.nominal) || 0;
      else if (t.tipe === 'Keluar') totalNominal -= Number(t.nominal) || 0;
    } else {
      totalNominal += Number(t.nominal) || 0;
    }
  });

  var labelEl = document.getElementById('historySummaryLabel');
  var subEl = document.getElementById('historySummarySub');
  var totalEl = document.getElementById('historyTotalAmount');

  var tipeText = tipeFilter === 'ALL' ? 'Selisih Masuk - Keluar'
               : (tipeFilter === 'Keluar' ? 'Total Pengeluaran'
               : (tipeFilter === 'Masuk' ? 'Total Pemasukan' : 'Total Transfer'));

  var rangeText = (startDate || endDate)
    ? ((startDate || 'Awal') + ' s/d ' + (endDate || 'Akhir'))
    : 'Semua tanggal di bulan terpilih';

  labelEl.textContent = tipeText + ' (' + filtered.length + ' transaksi)';
  subEl.textContent = rangeText;

  totalEl.className = 'summary-total ' + (tipeFilter !== 'ALL' ? tipeFilter : (totalNominal < 0 ? 'Keluar' : 'Masuk'));
  if (tipeFilter === 'ALL' && totalNominal < 0) {
    totalEl.textContent = '-' + formatRp(Math.abs(totalNominal));
  } else {
    totalEl.textContent = formatRp(totalNominal);
  }

  var html = filtered.map(function(t) { return buildTrxCard(t, true); }).join('');
  document.getElementById('fullTransactionsList').innerHTML = html || '<p class="empty-state">Tidak ada transaksi yang cocok.</p>';
}

async function handleDeleteTrx(id) {
  if (!confirm('Yakin ingin menghapus transaksi ini? Saldo dompet akan otomatis menyesuaikan.')) return;
  showLoader(true);
  try {
    var res = await callGasApi({ action: 'deleteTransaction', id: id });
    showLoader(false);
    showToast(res.message);
    if (res.success) loadData();
  } catch (err) {
    showLoader(false);
    showToast('Error: ' + err.message);
  }
}

async function handleAddWallet() {
  var nama = document.getElementById('newWalletName').value;
  var saldo = document.getElementById('newWalletBalance').value.replace(/\D/g, '');
  var ikon = document.getElementById('newWalletIcon').value;

  if (!nama.trim()) {
    showToast('Nama dompet wajib diisi!');
    return;
  }

  showLoader(true);
  try {
    var res = await callGasApi({ action: 'addWallet', nama: nama, saldo: saldo, ikon: ikon });
    showLoader(false);
    showToast(res.message);
    if (res.success) {
      document.getElementById('newWalletName').value = '';
      document.getElementById('newWalletBalance').value = '';
      loadData();
    }
  } catch (err) {
    showLoader(false);
    showToast('Error: ' + err.message);
  }
}

function fillCategoryForm() {
  var id = document.getElementById('editKatSelect').value;
  if (!id) {
    document.getElementById('editKatNama').value = '';
    document.getElementById('editKatLimit').value = '';
    return;
  }
  var found = appState.data.categories.find(function(c) { return c.id === id; });
  if (found) {
    document.getElementById('editKatTipe').value = found.tipe;
    document.getElementById('editKatNama').value = found.nama;
    document.getElementById('editKatLimit').value = formatNumberOnly(found.limit);
    document.getElementById('editKatWarna').value = found.warna;
  }
}

async function handleSaveCategory() {
  var id = document.getElementById('editKatSelect').value;
  var tipe = document.getElementById('editKatTipe').value;
  var nama = document.getElementById('editKatNama').value;
  var limit = document.getElementById('editKatLimit').value.replace(/\D/g, '');
  var warna = document.getElementById('editKatWarna').value;

  if (!nama.trim()) {
    showToast('Nama kategori wajib diisi!');
    return;
  }

  showLoader(true);
  try {
    var res = await callGasApi({
      action: 'saveCategoryBudget',
      id: id,
      tipe: tipe,
      nama: nama,
      limit: limit,
      warna: warna
    });
    showLoader(false);
    showToast(res.message);
    if (res.success) loadData();
  } catch (err) {
    showLoader(false);
    showToast('Error: ' + err.message);
  }
}

function fillSettingsForm() {
  var s = appState.data.settings;
  document.getElementById('setNamaKeluarga').value = s.NAMA_KELUARGA || '';
  document.getElementById('setTargetNama').value = s.TARGET_TABUNGAN_NAMA || '';
  document.getElementById('setTargetNominal').value = formatNumberOnly(s.TARGET_TABUNGAN_NOMINAL || 0);
}

async function handleSaveSettings() {
  var newPin = document.getElementById('setNewPin').value;
  var namaKeluarga = document.getElementById('setNamaKeluarga').value;
  var targetNama = document.getElementById('setTargetNama').value;
  var targetNominal = document.getElementById('setTargetNominal').value.replace(/\D/g, '');

  if (newPin && newPin.length < 4) {
    showToast('PIN minimal 4 digit angka!');
    return;
  }

  showLoader(true);
  try {
    var res = await callGasApi({
      action: 'updateSettings',
      newPin: newPin,
      namaKeluarga: namaKeluarga,
      targetNama: targetNama,
      targetNominal: targetNominal
    });
    showLoader(false);
    showToast(res.message);
    document.getElementById('setNewPin').value = '';
    if (res.success) loadData();
  } catch (err) {
    showLoader(false);
    showToast('Error: ' + err.message);
  }
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-panel').forEach(function(p) { p.classList.remove('active'); });
  document.querySelectorAll('.nav-item').forEach(function(n) { n.classList.remove('active'); });

  document.getElementById('tab-' + tabName).classList.add('active');
  var activeNav = document.querySelector('.nav-item[data-tab="' + tabName + '"]');
  if (activeNav) activeNav.classList.add('active');
}

function formatRp(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function formatNumberOnly(num) {
  return Number(num || 0).toLocaleString('id-ID');
}

function formatRupiahInput(el) {
  var val = el.value.replace(/\D/g, '');
  el.value = val ? Number(val).toLocaleString('id-ID') : '';
}

function showLoader(show) {
  document.getElementById('loaderOverlay').classList.toggle('hidden', !show);
}

function showToast(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(function() { t.classList.remove('show'); }, 2800);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
