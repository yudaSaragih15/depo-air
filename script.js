import * as THREE from 'three';
import { OrbitControls } from 'https://unpkg.com/three@0.128.0/examples/jsm/controls/OrbitControls.js';

// ========== KONSTANTA ==========
let GALON_LITER = 19;
let truckTanks = [];
let depotTanks = [];
let dataPelanggan = [];
let riwayatPenjualan = [];
let depotCurrentStock = 0;
let isCustomerMode = true;
let isAdminLoggedIn = false;
let adminPassword = localStorage.getItem('adminPassword') || 'admin123';

let scene, camera, renderer, controls, tankGroup, waterGroup;
let currentView = 'truck';

// ========== GOOGLE SHEETS API (URL BARU) ==========
const SHEET_URL = 'https://script.google.com/macros/s/AKfycbxGdxTQVeP7qAYkEZJ6rhGz-bzKl10ah9qtH9CwXx_r0HuXUB1gNaY-hpUrPemeJ2gw2g/exec';
const API_TOKEN = 'rahasia123'; // Harus sama dengan SECRET_TOKEN di Apps Script

// ========== FUNGSI VOLUME ==========
function computeVolume(shape, values) {
    if (shape === 'rect') {
        let p = parseFloat(values.p) || 0;
        let l = parseFloat(values.l) || 0;
        let t = parseFloat(values.t) || 0;
        return (p * l * t) / 1000;
    } 
    else if (shape === 'cyl') {
        let r = parseFloat(values.r) || 0;
        let h = parseFloat(values.h) || 0;
        return (Math.PI * r * r * h) / 1000;
    }
    else if (shape === 'trapezoid') {
        let a = parseFloat(values.a) || 0;
        let b = parseFloat(values.b) || 0;
        let tTrap = parseFloat(values.tTrap) || 0;
        let panjang = parseFloat(values.panjang) || 0;
        let luas = ((a + b) / 2) * tTrap;
        return (luas * panjang) / 1000;
    }
    else if (shape === 'oval') {
        let a = parseFloat(values.a) || 0;
        let b = parseFloat(values.b) || 0;
        let panjang = parseFloat(values.panjang) || 0;
        let luas = Math.PI * a * b;
        return (luas * panjang) / 1000;
    }
    else if (shape === 'manualPoints') {
        let points = values.points || [];
        let panjang = parseFloat(values.panjang) || 0;
        if (points.length < 2) return 0;
        let area = 0;
        for (let i = 0; i < points.length - 1; i++) {
            let y1 = points[i].y, x1 = points[i].x;
            let y2 = points[i+1].y, x2 = points[i+1].x;
            area += (x1 + x2) * (y2 - y1) / 2;
        }
        area = area * 2;
        return (area * panjang) / 1000;
    }
    else if (shape === 'kerucut') {
        let r = parseFloat(values.r) || 0;
        let t = parseFloat(values.t) || 0;
        return (Math.PI * r * r * t) / 3000;
    }
    else if (shape === 'setengahBola') {
        let r = parseFloat(values.r) || 0;
        return (2 * Math.PI * r * r * r) / 3000;
    }
    else if (shape === 'parabola') {
        let r = parseFloat(values.r) || 0;
        let t = parseFloat(values.t) || 0;
        return (Math.PI * r * r * t) / 2000;
    }
    return 0;
}

// ========== RENDER TANGKI UI ==========
function renderTankInputs(tank, index, type) {
    let shape = tank.shape;
    let values = tank.values;
    let tankName = tank.name || `Tangki ${index+1}`;
    let dimHtml = '';
    if (shape === 'rect') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Panjang (cm)" class="rect-p" value="${values.p || 100}"><input type="number" placeholder="Lebar (cm)" class="rect-l" value="${values.l || 80}"><input type="number" placeholder="Tinggi (cm)" class="rect-t" value="${values.t || 60}"></div>`;
    } else if (shape === 'cyl') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Jari-jari (cm)" class="cyl-r" value="${values.r || 50}"><input type="number" placeholder="Tinggi (cm)" class="cyl-h" value="${values.h || 120}"></div>`;
    } else if (shape === 'trapezoid') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Lebar bawah (cm)" class="trap-a" value="${values.a || 60}"><input type="number" placeholder="Lebar atas (cm)" class="trap-b" value="${values.b || 40}"><input type="number" placeholder="Tinggi trapesium (cm)" class="trap-t" value="${values.tTrap || 50}"><input type="number" placeholder="Panjang (cm)" class="trap-length" value="${values.panjang || 150}"></div>`;
    } else if (shape === 'oval') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Sumbu mayor (cm)" class="oval-a" value="${values.a || 60}"><input type="number" placeholder="Sumbu minor (cm)" class="oval-b" value="${values.b || 40}"><input type="number" placeholder="Panjang (cm)" class="oval-length" value="${values.panjang || 200}"></div>`;
    } else if (shape === 'kerucut') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Jari-jari (cm)" class="kerucut-r" value="${values.r || 50}"><input type="number" placeholder="Tinggi (cm)" class="kerucut-t" value="${values.t || 100}"></div>`;
    } else if (shape === 'setengahBola') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Jari-jari (cm)" class="bola-r" value="${values.r || 50}"></div>`;
    } else if (shape === 'parabola') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Jari-jari maks (cm)" class="parabola-r" value="${values.r || 50}"><input type="number" placeholder="Tinggi (cm)" class="parabola-t" value="${values.t || 100}"></div>`;
    } else if (shape === 'manualPoints') {
        dimHtml = `<div class="dim-inputs"><input type="number" placeholder="Panjang (cm)" class="manual-length" value="${values.panjang || 200}"><div class="info-text">Manual titik: edit langsung di kode atau fitur nanti</div></div>`;
    }
    return `<div class="tank-item" data-index="${index}" data-type="${type}"><div class="tank-header"><input type="text" class="tank-name-input" placeholder="Nama/Kode" value="${tankName.replace(/"/g, '&quot;')}"><button class="remove-tank">Hapus</button></div><select class="shape-select"><option value="rect" ${shape==='rect'?'selected':''}>Balok</option><option value="cyl" ${shape==='cyl'?'selected':''}>Silinder</option><option value="trapezoid" ${shape==='trapezoid'?'selected':''}>Trapesium</option><option value="oval" ${shape==='oval'?'selected':''}>Oval (Elips)</option><option value="manualPoints" ${shape==='manualPoints'?'selected':''}>Manual Titik</option><option value="kerucut" ${shape==='kerucut'?'selected':''}>Kerucut</option><option value="setengahBola" ${shape==='setengahBola'?'selected':''}>Setengah Bola</option><option value="parabola" ${shape==='parabola'?'selected':''}>Parabola</option></select><div class="dynamic-inputs">${dimHtml}</div></div>`;
}

// ========== EVENT HANDLER TANGKI ==========
function attachTankEvents() {
    const truckContainer = document.getElementById('truckTanksContainer');
    const depotContainer = document.getElementById('depotTanksContainer');
    if (truckContainer) {
        truckContainer.removeEventListener('click', handleTankClick);
        truckContainer.removeEventListener('change', handleTankChange);
        truckContainer.removeEventListener('input', handleTankInput);
        truckContainer.addEventListener('click', handleTankClick);
        truckContainer.addEventListener('change', handleTankChange);
        truckContainer.addEventListener('input', handleTankInput);
    }
    if (depotContainer) {
        depotContainer.removeEventListener('click', handleTankClick);
        depotContainer.removeEventListener('change', handleTankChange);
        depotContainer.removeEventListener('input', handleTankInput);
        depotContainer.addEventListener('click', handleTankClick);
        depotContainer.addEventListener('change', handleTankChange);
        depotContainer.addEventListener('input', handleTankInput);
    }
}

function handleTankClick(e) {
    if (e.target.classList.contains('remove-tank')) {
        const tankItem = e.target.closest('.tank-item');
        const idx = parseInt(tankItem.dataset.index);
        const type = tankItem.dataset.type;
        if (type === 'truck') {
            truckTanks.splice(idx, 1);
            if (truckTanks.length === 0) truckTanks.push(createDefaultTank());
        } else {
            depotTanks.splice(idx, 1);
            if (depotTanks.length === 0) depotTanks.push(createDefaultTank());
        }
        reRenderAll();
        updateDepotStockFromTanks();
    }
}

function handleTankChange(e) {
    if (e.target.classList.contains('shape-select')) {
        const tankItem = e.target.closest('.tank-item');
        const idx = parseInt(tankItem.dataset.index);
        const type = tankItem.dataset.type;
        const newShape = e.target.value;
        let tank = (type === 'truck') ? truckTanks[idx] : depotTanks[idx];
        if (tank) {
            tank.shape = newShape;
            if (newShape === 'rect') tank.values = { p:100, l:80, t:60 };
            else if (newShape === 'cyl') tank.values = { r:50, h:120 };
            else if (newShape === 'trapezoid') tank.values = { a:60, b:40, tTrap:50, panjang:150 };
            else if (newShape === 'oval') tank.values = { a:60, b:40, panjang:200 };
            else if (newShape === 'manualPoints') tank.values = { points: [{x:30, y:0},{x:30, y:50}], panjang:200 };
            else if (newShape === 'kerucut') tank.values = { r:50, t:100 };
            else if (newShape === 'setengahBola') tank.values = { r:50 };
            else if (newShape === 'parabola') tank.values = { r:50, t:100 };
            reRenderAll();
            updateDepotStockFromTanks();
        }
    }
    updateVolumesAndSave();
}

function handleTankInput(e) {
    updateVolumesAndSave();
    updateDepotStockFromTanks();
}

function createDefaultTank() {
    return { name: 'Tangki Baru', shape: 'rect', values: { p:100, l:80, t:60 } };
}

function readCurrentValuesFromDOM() {
    const readTanks = (containerId) => {
        let tanks = [];
        const container = document.getElementById(containerId);
        if (!container) return tanks;
        const items = container.querySelectorAll('.tank-item');
        for (let item of items) {
            let nameInput = item.querySelector('.tank-name-input');
            let name = nameInput ? nameInput.value : 'Tangki';
            let shape = item.querySelector('.shape-select').value;
            let values = {};
            if (shape === 'rect') {
                values.p = parseFloat(item.querySelector('.rect-p')?.value) || 0;
                values.l = parseFloat(item.querySelector('.rect-l')?.value) || 0;
                values.t = parseFloat(item.querySelector('.rect-t')?.value) || 0;
            } else if (shape === 'cyl') {
                values.r = parseFloat(item.querySelector('.cyl-r')?.value) || 0;
                values.h = parseFloat(item.querySelector('.cyl-h')?.value) || 0;
            } else if (shape === 'trapezoid') {
                values.a = parseFloat(item.querySelector('.trap-a')?.value) || 0;
                values.b = parseFloat(item.querySelector('.trap-b')?.value) || 0;
                values.tTrap = parseFloat(item.querySelector('.trap-t')?.value) || 0;
                values.panjang = parseFloat(item.querySelector('.trap-length')?.value) || 0;
            } else if (shape === 'oval') {
                values.a = parseFloat(item.querySelector('.oval-a')?.value) || 0;
                values.b = parseFloat(item.querySelector('.oval-b')?.value) || 0;
                values.panjang = parseFloat(item.querySelector('.oval-length')?.value) || 0;
            } else if (shape === 'kerucut') {
                values.r = parseFloat(item.querySelector('.kerucut-r')?.value) || 0;
                values.t = parseFloat(item.querySelector('.kerucut-t')?.value) || 0;
            } else if (shape === 'setengahBola') {
                values.r = parseFloat(item.querySelector('.bola-r')?.value) || 0;
            } else if (shape === 'parabola') {
                values.r = parseFloat(item.querySelector('.parabola-r')?.value) || 0;
                values.t = parseFloat(item.querySelector('.parabola-t')?.value) || 0;
            } else if (shape === 'manualPoints') {
                values.panjang = parseFloat(item.querySelector('.manual-length')?.value) || 200;
                values.points = [{x:30, y:0},{x:30, y:50}];
            }
            tanks.push({ name, shape, values });
        }
        return tanks;
    };
    truckTanks = readTanks('truckTanksContainer');
    depotTanks = readTanks('depotTanksContainer');
    if (truckTanks.length === 0) truckTanks.push(createDefaultTank());
    if (depotTanks.length === 0) depotTanks.push(createDefaultTank());
}

function computeTotalVolume(tanksArray) {
    let total = 0;
    for (let tank of tanksArray) {
        total += computeVolume(tank.shape, tank.values);
    }
    return total;
}

function updateDepotStockFromTanks() {
    let totalKapasitas = computeTotalVolume(depotTanks);
    if (depotCurrentStock > totalKapasitas) depotCurrentStock = totalKapasitas;
    if (depotCurrentStock === 0 && totalKapasitas > 0) depotCurrentStock = totalKapasitas;
    updateSisaAirDisplay();
    saveToLocalStorage();
}

function updateSisaAirDisplay() {
    const el = document.getElementById('sisaAirDepot');
    if (el) el.innerHTML = depotCurrentStock.toFixed(2);
}

function updateVolumesAndSave() {
    readCurrentValuesFromDOM();
    let totalTruck = computeTotalVolume(truckTanks);
    let totalDepot = computeTotalVolume(depotTanks);
    document.getElementById('totalTruckVol').innerText = totalTruck.toFixed(2);
    document.getElementById('totalDepotVol').innerText = totalDepot.toFixed(2);
    document.getElementById('truckGalon').innerHTML = (totalTruck / GALON_LITER).toFixed(2) + ' galon';
    document.getElementById('depotGalon').innerHTML = (totalDepot / GALON_LITER).toFixed(2) + ' galon';
    updateDepotStockFromTanks();
    update3DFromCurrentView();
    saveToLocalStorage();
    updateTimeAndPrice();
}

function reRenderAll() {
    const truckCont = document.getElementById('truckTanksContainer');
    const depotCont = document.getElementById('depotTanksContainer');
    if (truckCont) truckCont.innerHTML = truckTanks.map((t, idx) => renderTankInputs(t, idx, 'truck')).join('');
    if (depotCont) depotCont.innerHTML = depotTanks.map((t, idx) => renderTankInputs(t, idx, 'depot')).join('');
    attachTankEvents();
    updateVolumesAndSave();
}

function updateGalonSize() {
    const select = document.getElementById('ukuranGalon');
    const customGroup = document.getElementById('customGalonGroup');
    const customInput = document.getElementById('customGalonValue');
    if (select.value === 'custom') {
        customGroup.style.display = 'block';
        let customVal = parseFloat(customInput.value);
        GALON_LITER = isNaN(customVal) ? 19 : customVal;
    } else {
        customGroup.style.display = 'none';
        GALON_LITER = parseFloat(select.value);
    }
    updateVolumesAndSave();
}

function updateTimeAndPrice() {
    const totalTruck = computeTotalVolume(truckTanks);
    const debit = parseFloat(document.getElementById('debit').value) || 0;
    let volMove = parseFloat(document.getElementById('volumeToMove').value);
    if (isNaN(volMove)) volMove = totalTruck;
    const waktu = volMove / debit;
    if (debit>0 && volMove>0) {
        document.getElementById('timeResult').innerHTML = `⏱️ Waktu: ${waktu.toFixed(2)} menit (${(waktu/60).toFixed(2)} jam) untuk ${volMove.toFixed(0)} L.`;
    } else {
        document.getElementById('timeResult').innerHTML = '⏳ Masukkan debit dan volume.';
    }
    document.getElementById('movedGalon').innerHTML = (volMove / GALON_LITER).toFixed(2);
    
    let hargaLiter = parseFloat(document.getElementById('hargaLiter').value) || 0;
    let hargaGalonInput = parseFloat(document.getElementById('hargaGalon').value) || 0;
    let volume = parseFloat(document.getElementById('volumeTransaksi').value);
    let satuan = document.getElementById('satuanVolume')?.value || 'liter';
    if (isNaN(volume)) volume = 0;
    
    if (hargaGalonInput > 0) {
        hargaLiter = hargaGalonInput / GALON_LITER;
        document.getElementById('hargaLiter').value = hargaLiter.toFixed(2);
    } else if (hargaLiter > 0) {
        let hitungGalon = hargaLiter * GALON_LITER;
        document.getElementById('hargaGalon').value = hitungGalon.toFixed(2);
    }
    
    let totalHarga = 0;
    if (satuan === 'galon') {
        totalHarga = volume * hargaGalonInput;
    } else {
        totalHarga = volume * hargaLiter;
    }
    document.getElementById('hargaResult').innerHTML = `💵 Total biaya: Rp ${totalHarga.toLocaleString('id-ID')}`;
}

function updateRingkasanPenjualan() {
    const now = new Date();
    const bulanIni = now.getMonth();
    const tahunIni = now.getFullYear();
    const penjualanBulanIni = riwayatPenjualan.filter(p => {
        const tgl = new Date(p.tanggal);
        return tgl.getMonth() === bulanIni && tgl.getFullYear() === tahunIni;
    });
    const totalPenjualan = penjualanBulanIni.reduce((sum, p) => sum + p.totalHarga, 0);
    const totalGalon = penjualanBulanIni.reduce((sum, p) => sum + p.jumlahGalon, 0);
    const ringkasanDiv = document.getElementById('ringkasanPenjualan');
    if (ringkasanDiv) {
        ringkasanDiv.innerHTML = `
            📅 Bulan ${bulanIni+1}/${tahunIni}<br>
            🧃 Total galon terjual: ${totalGalon} galon<br>
            💰 Total pendapatan: Rp ${totalPenjualan.toLocaleString('id-ID')}
        `;
    }
}

function downloadLaporan() {
    if (riwayatPenjualan.length === 0) {
        alert('Belum ada data penjualan.');
        return;
    }
    let csv = "Tanggal,Nama Pelanggan,Jumlah Galon,Total Harga (Rp)\n";
    riwayatPenjualan.forEach(p => {
        const tglLokal = new Date(p.tanggal).toLocaleString('id-ID');
        csv += `"${tglLokal}","${p.nama}",${p.jumlahGalon},${p.totalHarga}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.setAttribute('download', 'laporan_penjualan.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function prosesTransaksi() {
    if (depotCurrentStock <= 0) {
        alert('Stok depot kosong! Tidak dapat melakukan transaksi.');
        return;
    }

    let volume = parseFloat(document.getElementById('volumeTransaksi').value);
    let satuan = document.getElementById('satuanVolume').value;
    let hargaPerGalon = parseFloat(document.getElementById('hargaGalon').value) || 5000;

    if (isNaN(volume) || volume <= 0) {
        alert('Masukkan volume transaksi yang valid!');
        return;
    }

    let volumeLiter = (satuan === 'galon') ? volume * GALON_LITER : volume;
    if (volumeLiter > depotCurrentStock) {
        alert(`Stok depot tidak mencukupi! Sisa stok: ${depotCurrentStock.toFixed(2)} liter.`);
        return;
    }

    depotCurrentStock -= volumeLiter;
    updateSisaAirDisplay();

    let jumlahGalon = (satuan === 'galon') ? volume : volume / GALON_LITER;
    let totalHarga = (satuan === 'galon') ? volume * hargaPerGalon : volume * (hargaPerGalon / GALON_LITER);

    let namaPelanggan = prompt('Nama pelanggan:', 'Pelanggan');
    if (!namaPelanggan) namaPelanggan = 'Pelanggan';

    riwayatPenjualan.push({
        tanggal: new Date().toISOString(),
        nama: namaPelanggan,
        jumlahGalon: jumlahGalon,
        totalHarga: totalHarga
    });

    saveToLocalStorage();
    updateRingkasanPenjualan();

    alert(`Transaksi berhasil!\nJumlah: ${jumlahGalon.toFixed(2)} galon\nTotal: Rp ${totalHarga.toLocaleString('id-ID')}\nSisa stok depot: ${depotCurrentStock.toFixed(2)} liter`);
}

// ========== 3D ==========
function init3D() {
    const container = document.getElementById('canvas3d-container');
    if (!container) return;
    const width = container.clientWidth;
    const height = 400;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a2a32);
    camera = new THREE.PerspectiveCamera(45, width/height, 0.1, 1000);
    camera.position.set(2, 1.5, 2.5);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enableZoom = true;
    controls.target.set(0, 0.8, 0);
    const ambient = new THREE.AmbientLight(0x404060);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(5,10,7);
    scene.add(dirLight);
    const backLight = new THREE.PointLight(0x4466cc, 0.5);
    backLight.position.set(-2,3,-4);
    scene.add(backLight);
    const grid = new THREE.GridHelper(5,20,0x888888,0x444444);
    grid.position.y = -0.1;
    scene.add(grid);
    function animate() {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
    }
    animate();
    window.addEventListener('resize', () => {
        const newWidth = container.clientWidth;
        camera.aspect = newWidth / height;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, height);
    });
}

function update3DFromCurrentView() {
    if (!scene || !renderer) return;
    const tanks = (currentView === 'truck') ? truckTanks : depotTanks;
    const totalVolume = computeTotalVolume(tanks);
    const mainTank = tanks[0];
    if (!mainTank) return;
    const shape = mainTank.shape;
    const vals = mainTank.values;
    const scale = 0.01;
    if (tankGroup) scene.remove(tankGroup);
    tankGroup = new THREE.Group();
    const percent = 1;
    const tankMat = new THREE.MeshPhongMaterial({ color: 0x88aaff, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
    const waterMat = new THREE.MeshPhongMaterial({ color: 0x3399ff, transparent: true, opacity: 0.8 });
    let tankMesh, waterMesh;
    if (shape === 'rect') {
        const w = vals.p * scale, h = vals.t * scale, d = vals.l * scale;
        tankMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.BoxGeometry(w*0.96, h*percent, d*0.96), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    } else if (shape === 'cyl') {
        const r = vals.r * scale, h = vals.h * scale;
        tankMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.CylinderGeometry(r*0.96, r*0.96, h*percent, 32), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    } else if (shape === 'oval') {
        const w = vals.a * scale, d = vals.b * scale, h = vals.panjang * scale;
        tankMesh = new THREE.Mesh(new THREE.BoxGeometry(w*2, h, d*2), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.BoxGeometry(w*1.9, h*percent, d*1.9), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    } else if (shape === 'trapezoid') {
        const w = (vals.a + vals.b)/2 * scale, h = vals.panjang * scale, d = vals.tTrap * scale;
        tankMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.BoxGeometry(w*0.96, h*percent, d*0.96), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    } else if (shape === 'kerucut') {
        const r = vals.r * scale, h = vals.t * scale;
        tankMesh = new THREE.Mesh(new THREE.CylinderGeometry(0, r, h, 32), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0, r, h*percent, 32), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    } else if (shape === 'setengahBola') {
        const r = vals.r * scale;
        const geom = new THREE.SphereGeometry(r, 32, 32, 0, Math.PI*2, 0, Math.PI/2);
        tankMesh = new THREE.Mesh(geom, tankMat);
        tankMesh.position.set(0, 0, 0);
        waterMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 32, 0, Math.PI*2, 0, Math.PI/2), waterMat);
        waterMesh.position.set(0, 0, 0);
    } else if (shape === 'parabola') {
        const r = vals.r * scale, h = vals.t * scale;
        tankMesh = new THREE.Mesh(new THREE.CylinderGeometry(r*0.8, r*0.8, h, 32), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.CylinderGeometry(r*0.76, r*0.76, h*percent, 32), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    } else {
        const w = 1, h = 1, d = 1;
        tankMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tankMat);
        tankMesh.position.set(0, h/2, 0);
        waterMesh = new THREE.Mesh(new THREE.BoxGeometry(w*0.96, h*percent, d*0.96), waterMat);
        waterMesh.position.set(0, (h*percent)/2, 0);
    }
    tankGroup.add(tankMesh);
    tankGroup.add(waterMesh);
    scene.add(tankGroup);
    let dimText = '';
    if (shape === 'rect') dimText = `Balok: P=${vals.p} cm, L=${vals.l} cm, T=${vals.t} cm`;
    else if (shape === 'cyl') dimText = `Silinder: r=${vals.r} cm, Tinggi=${vals.h} cm`;
    else if (shape === 'oval') dimText = `Oval: mayor=${vals.a} cm, minor=${vals.b} cm, panjang=${vals.panjang} cm`;
    else if (shape === 'trapezoid') dimText = `Trapesium: bawah=${vals.a} cm, atas=${vals.b} cm, tinggi=${vals.tTrap} cm, panjang=${vals.panjang} cm`;
    else if (shape === 'kerucut') dimText = `Kerucut: r=${vals.r} cm, t=${vals.t} cm`;
    else if (shape === 'setengahBola') dimText = `Setengah Bola: r=${vals.r} cm`;
    else if (shape === 'parabola') dimText = `Parabola: r=${vals.r} cm, t=${vals.t} cm`;
    else dimText = `Manual titik, panjang=${vals.panjang} cm`;
    document.getElementById('dimensi3d').innerHTML = `🔍 ${dimText} | Total ${currentView==='truck'?'truk':'depot'}: ${totalVolume.toFixed(1)} L`;
}

// ========== LOGIN ADMIN & GANTI PASSWORD ==========
function loginAdmin() {
    const pwd = prompt('Masukkan password admin (default: admin123):');
    if (pwd === adminPassword) {
        isAdminLoggedIn = true;
        localStorage.setItem('adminLoggedIn', 'true');
        document.getElementById('loginAdminBtn').style.display = 'none';
        document.getElementById('toggleModeBtn').style.display = '';
        document.getElementById('changePasswordBtn').style.display = '';
        document.getElementById('poinBtn').style.display = '';
        
        if (adminPassword === 'admin123') {
            alert('Login berhasil! Segera ubah password Anda melalui tombol "Ganti Password" untuk keamanan.');
        } else {
            alert('Login berhasil!');
        }
        
        if (typeof tampilkanPesananAdmin === 'function') tampilkanPesananAdmin();
        updateRingkasanPenjualan();
    } else {
        alert('Password salah! Gunakan password default "admin123" atau hubungi pemilik depot untuk reset.');
    }
}

function changePassword() {
    const oldPwd = prompt('Masukkan password lama:');
    if (oldPwd !== adminPassword) {
        alert('Password lama salah!');
        return;
    }
    const newPwd = prompt('Masukkan password baru (minimal 4 karakter):');
    if (!newPwd || newPwd.length < 4) {
        alert('Password baru minimal 4 karakter!');
        return;
    }
    const confirmPwd = prompt('Konfirmasi password baru:');
    if (newPwd !== confirmPwd) {
        alert('Konfirmasi password tidak cocok!');
        return;
    }
    adminPassword = newPwd;
    localStorage.setItem('adminPassword', adminPassword);
    alert('Password berhasil diubah! Silakan login ulang dengan password baru.');
    isAdminLoggedIn = false;
    localStorage.removeItem('adminLoggedIn');
    document.getElementById('loginAdminBtn').style.display = '';
    document.getElementById('toggleModeBtn').style.display = 'none';
    document.getElementById('changePasswordBtn').style.display = 'none';
    document.getElementById('poinBtn').style.display = 'none';
    const adminElements = document.querySelectorAll('.admin-only');
    const customerElements = document.querySelectorAll('.customer-only');
    adminElements.forEach(el => el.style.display = 'none');
    customerElements.forEach(el => el.style.display = 'block');
}

function toggleMode() {
    if (!isAdminLoggedIn) {
        alert('Anda belum login! Klik "Login Admin" terlebih dahulu.');
        return;
    }
    isCustomerMode = !isCustomerMode;
    const btn = document.getElementById('toggleModeBtn');
    const adminElements = document.querySelectorAll('.admin-only');
    const customerElements = document.querySelectorAll('.customer-only');
    if (isCustomerMode) {
        btn.textContent = '🔑 Mode Admin';
        adminElements.forEach(el => el.style.display = 'none');
        customerElements.forEach(el => el.style.display = 'block');
    } else {
        btn.textContent = '👥 Mode Pelanggan';
        adminElements.forEach(el => el.style.display = '');
        customerElements.forEach(el => el.style.display = 'none');
        if (!scene) init3D();
        update3DFromCurrentView();
        if (typeof tampilkanPesananAdmin === 'function') tampilkanPesananAdmin();
        updateRingkasanPenjualan();
    }
}

// ========== POIN & PELANGGAN ==========
function renderTabelPelanggan() {
    const tbody = document.getElementById('tbodyPoin');
    if (!tbody) return;
    const search = document.getElementById('cariPelanggan')?.value.toLowerCase() || '';
    const filtered = dataPelanggan.filter(p => p.nama.toLowerCase().includes(search));
    tbody.innerHTML = '';
    filtered.forEach(p => {
        const row = tbody.insertRow();
        row.insertCell(0).innerText = p.nama;
        row.insertCell(1).innerText = p.totalGalon;
        row.insertCell(2).innerText = p.totalPoin;
        row.insertCell(3).innerText = p.poinDitukar;
        row.insertCell(4).innerText = p.totalPoin - p.poinDitukar;
        const btnCell = row.insertCell(5);
        const btn = document.createElement('button');
        btn.innerText = 'Hapus';
        btn.className = 'btn-hapus-pelanggan';
        btn.onclick = () => {
            dataPelanggan = dataPelanggan.filter(c => c.nama !== p.nama);
            saveToLocalStorage();
            renderTabelPelanggan();
        };
        btnCell.appendChild(btn);
    });
}

function tambahTransaksi() {
    const nama = document.getElementById('namaPelanggan').value.trim();
    const jml = parseInt(document.getElementById('jmlGalon').value);
    if (!nama || isNaN(jml) || jml<=0) { alert('Isi nama dan jumlah galon!'); return; }
    const poin = jml * 10;
    let pelanggan = dataPelanggan.find(p => p.nama === nama);
    if (pelanggan) {
        pelanggan.totalGalon += jml;
        pelanggan.totalPoin += poin;
    } else {
        dataPelanggan.push({ nama, totalGalon: jml, totalPoin: poin, poinDitukar: 0 });
    }
    const hargaPerGalon = parseFloat(document.getElementById('hargaGalon').value) || 5000;
    const totalHarga = jml * hargaPerGalon;
    riwayatPenjualan.push({
        tanggal: new Date().toISOString(),
        nama: nama,
        jumlahGalon: jml,
        totalHarga: totalHarga
    });
    saveToLocalStorage();
    renderTabelPelanggan();
    document.getElementById('namaPelanggan').value = '';
    updateRingkasanPenjualan();
    alert(`Transaksi ${nama} +${poin} poin, total Rp ${totalHarga.toLocaleString('id-ID')}`);
}

function tukarPoin() {
    const nama = document.getElementById('tukarNama').value.trim();
    if (!nama) { alert('Masukkan nama!'); return; }
    const pelanggan = dataPelanggan.find(p => p.nama === nama);
    if (!pelanggan) { alert('Pelanggan tidak ditemukan'); return; }
    const sisa = pelanggan.totalPoin - pelanggan.poinDitukar;
    if (sisa >= 100) {
        pelanggan.poinDitukar += 100;
        saveToLocalStorage();
        renderTabelPelanggan();
        alert(`${nama} menukar 100 poin → gratis 1 galon`);
    } else {
        alert(`Poin ${nama} sisa ${sisa}, belum cukup 100`);
    }
}

// ========== PESANAN DENGAN GOOGLE SHEETS (URL BARU) ==========
async function kirimPesananCustomer() {
    const nama = document.getElementById('customerOrderNama').value.trim();
    const jml = parseInt(document.getElementById('customerOrderJml').value);
    const alamat = document.getElementById('customerOrderAlamat').value.trim();
    const metode = document.getElementById('customerOrderMetode').value;
    const komentar = document.getElementById('customerOrderKomentar').value.trim();
    const depotTujuan = "Depot A";
    if (!nama || isNaN(jml) || jml <= 0) { alert('Isi nama dan jumlah galon!'); return; }
    const pesanan = {
        id: Date.now().toString(),
        nama, jumlah: jml, alamat: alamat || '-',
        metode: metode === 'antar' ? 'Antar ke rumah' : 'Ambil sendiri',
        komentar: komentar || '-', depot: depotTujuan,
        status: 'pending', tanggal: new Date().toLocaleString('id-ID')
    };
    try {
        await fetch(`${SHEET_URL}?token=${API_TOKEN}`, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(pesanan)
        });
        alert('✅ Pesanan berhasil dikirim!');
        document.getElementById('customerOrderNama').value = '';
        document.getElementById('customerOrderJml').value = '1';
        document.getElementById('customerOrderAlamat').value = '';
        document.getElementById('customerOrderKomentar').value = '';
    } catch (error) {
        console.error(error);
        alert('❌ Gagal mengirim pesanan.');
    }
}

async function konfirmasiPesanan(id) {
    try {
        await fetch(`${SHEET_URL}?token=${API_TOKEN}&action=update&id=${encodeURIComponent(id)}&status=confirmed`, {
            method: 'GET',
            mode: 'no-cors'
        });
        alert('✅ Pesanan dikonfirmasi!');
        tampilkanPesananAdmin();
    } catch (error) {
        console.error(error);
        alert('❌ Gagal mengonfirmasi.');
    }
}

async function tampilkanPesananAdmin() {
    const container = document.getElementById('daftarPesananAdmin');
    if (!container) return;
    try {
        const response = await fetch(`${SHEET_URL}?token=${API_TOKEN}`);
        let data = await response.json();
        let pesananList = [];
        if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0])) {
            pesananList = data.map(row => ({
                id: row[0], nama: row[1], jumlah: row[2], alamat: row[3],
                metode: row[4], komentar: row[5], depot: row[6], status: row[7], tanggal: row[8]
            }));
        } else if (Array.isArray(data) && typeof data[0] === 'object') {
            pesananList = data;
        }
        const depotSaya = "Depot A";
        pesananList = pesananList.filter(p => p.depot && p.depot.toLowerCase() === depotSaya.toLowerCase());
        if (pesananList.length === 0) {
            container.innerHTML = '<div class="info-text">Belum ada pesanan.</div>';
            return;
        }
        let html = '';
        pesananList.forEach(p => {
            html += `<div class="order-item">
                <strong>${escapeHtml(p.nama)}</strong> - ${p.tanggal}<br>
                Jumlah: ${p.jumlah} galon | Metode: ${p.metode}<br>
                Alamat: ${escapeHtml(p.alamat)}<br>
                <strong>Komentar:</strong> ${escapeHtml(p.komentar || '-')}<br>
                Status: <span class="${p.status === 'pending' ? 'status-pending' : 'status-confirmed'}">${p.status === 'pending' ? '⏳ Pending' : '✅ Dikonfirmasi'}</span>
                ${p.status === 'pending' ? `<br><button class="konfirmasi-btn" data-id="${p.id}">✅ Konfirmasi</button>` : ''}
            </div>`;
        });
        container.innerHTML = html;
        document.querySelectorAll('.konfirmasi-btn').forEach(btn => {
            btn.addEventListener('click', () => konfirmasiPesanan(btn.dataset.id));
        });
    } catch (error) {
        console.error(error);
        container.innerHTML = '<div class="info-text">Gagal memuat pesanan. Periksa koneksi.</div>';
    }
}

async function tampilkanCustomerRiwayat() {
    const nama = prompt('Masukkan nama Anda:');
    if (!nama) return;
    try {
        const response = await fetch(`${SHEET_URL}?token=${API_TOKEN}`);
        let data = await response.json();
        let pesananList = [];
        if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0])) {
            pesananList = data.map(row => ({ nama: row[1], jumlah: row[2], alamat: row[3], metode: row[4], komentar: row[5], status: row[7], tanggal: row[8] }));
        } else if (Array.isArray(data) && typeof data[0] === 'object') {
            pesananList = data;
        }
        const pesananSaya = pesananList.filter(p => p.nama && p.nama.toLowerCase() === nama.toLowerCase());
        const container = document.getElementById('customerRiwayatContainer');
        if (pesananSaya.length === 0) {
            container.innerHTML = '<div class="info-text">Belum ada pesanan atas nama tersebut.</div>';
            return;
        }
        let html = '';
        pesananSaya.forEach(p => {
            html += `<div class="order-item">
                <strong>📅 ${p.tanggal}</strong><br>
                Jumlah: ${p.jumlah} galon<br>
                Metode: ${p.metode}<br>
                Alamat: ${p.alamat}<br>
                Komentar: ${p.komentar || '-'}<br>
                Status: ${p.status === 'pending' ? '⏳ Menunggu konfirmasi' : '✅ Dikonfirmasi'}
            </div>`;
        });
        container.innerHTML = html;
    } catch (error) {
        console.error(error);
        alert('Gagal mengambil riwayat.');
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, m => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' }[m]));
}

function initPoinModal() {
    const modal = document.getElementById('poinModal');
    const btn = document.getElementById('poinBtn');
    const span = document.getElementsByClassName('close-poin-modal')[0];
    if (btn) btn.onclick = () => { modal.style.display = 'block'; renderTabelPelanggan(); tampilkanPesananAdmin(); };
    if (span) span.onclick = () => modal.style.display = 'none';
    window.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
    document.getElementById('tambahTransaksiBtn')?.addEventListener('click', tambahTransaksi);
    document.getElementById('tukarPoinBtn')?.addEventListener('click', tukarPoin);
    document.getElementById('cariPelanggan')?.addEventListener('input', renderTabelPelanggan);
    document.getElementById('refreshPesananAdmin')?.addEventListener('click', tampilkanPesananAdmin);
    setInterval(() => { if (modal && modal.style.display === 'block') tampilkanPesananAdmin(); }, 10000);
}

function initDarkMode() {
    const toggle = document.getElementById('darkModeToggle');
    toggle.addEventListener('click', () => {
        document.body.classList.toggle('dark-mode');
        toggle.innerHTML = document.body.classList.contains('dark-mode') ? '☀️ Mode Terang' : '🌙 Mode Malam';
        saveToLocalStorage();
    });
}

function initModal() {
    const modal = document.getElementById('rumusModal');
    const btn = document.getElementById('rumusBtn');
    const span = document.getElementsByClassName('close-modal')[0];
    btn.onclick = () => modal.style.display = 'block';
    span.onclick = () => modal.style.display = 'none';
    window.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
}

function saveToLocalStorage() {
    const data = {
        truckTanks, depotTanks,
        dataPelanggan, riwayatPenjualan, depotCurrentStock,
        hargaLiter: document.getElementById('hargaLiter').value,
        hargaGalon: document.getElementById('hargaGalon').value,
        debit: document.getElementById('debit').value,
        darkMode: document.body.classList.contains('dark-mode'),
        galonSize: document.getElementById('ukuranGalon').value,
        customGalon: document.getElementById('customGalonValue').value,
        adminLoggedIn: isAdminLoggedIn,
        adminPassword: adminPassword
    };
    localStorage.setItem('tankEstimator', JSON.stringify(data));
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('tankEstimator');
    if (saved) {
        const data = JSON.parse(saved);
        truckTanks = data.truckTanks || [createDefaultTank()];
        depotTanks = data.depotTanks || [createDefaultTank()];
        dataPelanggan = data.dataPelanggan || [];
        riwayatPenjualan = data.riwayatPenjualan || [];
        depotCurrentStock = data.depotCurrentStock !== undefined ? data.depotCurrentStock : computeTotalVolume(depotTanks);
        document.getElementById('hargaLiter').value = data.hargaLiter || 263;
        document.getElementById('hargaGalon').value = data.hargaGalon || 5000;
        document.getElementById('debit').value = data.debit || 100;
        if (data.darkMode) {
            document.body.classList.add('dark-mode');
            document.getElementById('darkModeToggle').innerHTML = '☀️ Mode Terang';
        }
        if (data.galonSize) {
            document.getElementById('ukuranGalon').value = data.galonSize;
            if (data.customGalon) document.getElementById('customGalonValue').value = data.customGalon;
            updateGalonSize();
        }
        if (data.adminLoggedIn) {
            isAdminLoggedIn = true;
            adminPassword = data.adminPassword || 'admin123';
            document.getElementById('loginAdminBtn').style.display = 'none';
            document.getElementById('toggleModeBtn').style.display = '';
            document.getElementById('changePasswordBtn').style.display = '';
            document.getElementById('poinBtn').style.display = '';
        }
    } else {
        truckTanks = [createDefaultTank()];
        depotTanks = [createDefaultTank()];
        riwayatPenjualan = [];
        depotCurrentStock = computeTotalVolume(depotTanks);
        if (!localStorage.getItem('adminPassword')) localStorage.setItem('adminPassword', 'admin123');
    }
    reRenderAll();
    renderTabelPelanggan();
    tampilkanPesananAdmin();
    updateRingkasanPenjualan();
    updateSisaAirDisplay();
}

function tampilkanCustomerPoin() {
    const nama = document.getElementById('customerCekNama').value.trim();
    const hasil = document.getElementById('customerHasilPoin');
    if (!nama) { hasil.innerHTML = '⚠️ Masukkan nama'; hasil.style.display='block'; return; }
    const pelanggan = dataPelanggan.find(p => p.nama.toLowerCase() === nama.toLowerCase());
    if (!pelanggan) { hasil.innerHTML = `❌ Nama "${nama}" tidak ditemukan.`; hasil.style.display='block'; return; }
    const sisa = pelanggan.totalPoin - pelanggan.poinDitukar;
    hasil.innerHTML = `<strong>Data Poin ${pelanggan.nama}</strong><br>Total galon: ${pelanggan.totalGalon}<br>Total poin: ${pelanggan.totalPoin}<br>Poin ditukar: ${pelanggan.poinDitukar}<br>Sisa poin: ${sisa}<br>${sisa>=100 ? '✅ Bisa tukar 1 galon gratis' : '➡️ Butuh '+(100-sisa)+' poin lagi'}`;
    hasil.style.display = 'block';
}

function bindGlobalButtons() {
    document.getElementById('calcTimeBtn')?.addEventListener('click', updateTimeAndPrice);
    document.getElementById('hitungHargaBtn')?.addEventListener('click', updateTimeAndPrice);
    document.getElementById('hargaGalon')?.addEventListener('input', () => {
        const galVal = parseFloat(document.getElementById('hargaGalon').value);
        if (!isNaN(galVal)) {
            document.getElementById('hargaLiter').value = (galVal / GALON_LITER).toFixed(2);
            updateTimeAndPrice();
        }
    });
    document.getElementById('debit')?.addEventListener('input', updateTimeAndPrice);
    document.getElementById('volumeToMove')?.addEventListener('input', updateTimeAndPrice);
    document.getElementById('volumeTransaksi')?.addEventListener('input', updateTimeAndPrice);
    document.getElementById('ukuranGalon')?.addEventListener('change', updateGalonSize);
    document.getElementById('customGalonValue')?.addEventListener('input', updateGalonSize);
    document.querySelectorAll('.add-tank-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = btn.dataset.target;
            if (target === 'truck') truckTanks.push(createDefaultTank());
            else depotTanks.push(createDefaultTank());
            reRenderAll();
        });
    });
    document.getElementById('viewTruckBtn')?.addEventListener('click', () => { currentView = 'truck'; update3DFromCurrentView(); });
    document.getElementById('viewDepotBtn')?.addEventListener('click', () => { currentView = 'depot'; update3DFromCurrentView(); });
    document.getElementById('searchTruck')?.addEventListener('input', (e) => {
        const val = e.target.value.toLowerCase();
        document.querySelectorAll('#truckTanksContainer .tank-item').forEach(item => {
            const name = item.querySelector('.tank-name-input')?.value.toLowerCase() || '';
            item.style.display = name.includes(val) ? '' : 'none';
        });
    });
    document.getElementById('searchDepot')?.addEventListener('input', (e) => {
        const val = e.target.value.toLowerCase();
        document.querySelectorAll('#depotTanksContainer .tank-item').forEach(item => {
            const name = item.querySelector('.tank-name-input')?.value.toLowerCase() || '';
            item.style.display = name.includes(val) ? '' : 'none';
        });
    });
    document.getElementById('loginAdminBtn')?.addEventListener('click', loginAdmin);
    document.getElementById('toggleModeBtn')?.addEventListener('click', toggleMode);
    document.getElementById('changePasswordBtn')?.addEventListener('click', changePassword);
    document.getElementById('customerCekPoinBtn')?.addEventListener('click', tampilkanCustomerPoin);
    document.getElementById('customerPesanBtn')?.addEventListener('click', kirimPesananCustomer);
    document.getElementById('customerRiwayatBtn')?.addEventListener('click', tampilkanCustomerRiwayat);
    document.getElementById('downloadLaporanBtn')?.addEventListener('click', downloadLaporan);
    document.getElementById('prosesTransaksiBtn')?.addEventListener('click', prosesTransaksi);
}

window.addEventListener('DOMContentLoaded', () => {
    loadFromLocalStorage();
    bindGlobalButtons();
    initDarkMode();
    initModal();
    initPoinModal();
    updateGalonSize();
    updateVolumesAndSave();
    const adminElements = document.querySelectorAll('.admin-only');
    const customerElements = document.querySelectorAll('.customer-only');
    adminElements.forEach(el => el.style.display = 'none');
    customerElements.forEach(el => el.style.display = 'block');
    setInterval(() => saveToLocalStorage(), 2000);
});