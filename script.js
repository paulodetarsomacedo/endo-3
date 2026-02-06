// ==========================================================
// 🧠 VARIÁVEIS GLOBAIS (TEM QUE SER A PRIMEIRA COISA)
// ==========================================================

// Controle da Mira
var crosshairState = { x: 0, y: 0, z: 0 };
var isCrosshairActive = false; // Define como TRUE para aparecer de início
var isDraggingCrosshair = false;
var crosshairDragOffset = { x: 0, y: 0 };


var obliqueDragState = {
    active: false,
    elementId: null,
    startAngle: 0,
    startYaw: 0,
    startPitch: 0,
    startRoll: 0,
    handleType: null, // 'vTop' | 'vBottom' | 'hLeft' | 'hRight'
    startRotX: 0,
    startRotY: 0,
    startRotZ: 0
};

var obliqueHandlesCache = {
    'endo-axial': null,
    'endo-coronal': null,
    'endo-sagittal': null
};

var obliqueHandleRadiusPx = 22; // área de toque (maior que o desenho)


// ==========================================================
// 🌀 OBLÍQUO (NOVO) - ESTADO GLOBAL
// ==========================================================
window.isObliqueModeActive = false;
var isObliqueModeActive = window.isObliqueModeActive;


// Euler angles em radianos: rotação global aplicada aos planos
var obliqueState = {
    rotX: 0,
    rotY: 0,
    rotZ: 0,

    // Durante o giro: preview rápido
    previewStep: 3, // 2 ou 3 costuma ser bom no iOS
    highQualityStep: 1 // alta resolução
};

var obliqueOrientation = {
    yaw: 0, // gira em torno de Z (axial)
    pitch: 0, // gira em torno de X
    roll: 0 // gira em torno de Y
};

// Cache simples para evitar renderizar demais por frame
var obliqueLastRenderTime = 0;
var obliqueMinFrameIntervalMs = 30; // ~33ms => ~30 FPS


// Controle do Volume
var volumeData = null;
var volumeMeta = {
    x: 0,
    y: 0,
    z: 0,
    pixelSpacing: 1.0,
    sliceThickness: 1.0,
    min: -1000,
    max: 3000
};

// Controle das Imagens
var mainStackIds = [];
var isEndoMPRInitialized = false;
var mobileStack = {
    imageIds: [],
    currentImageIdIndex: 0
};

// Brilho e Contraste (Preset Dental Padrão)
var safeState = {
    wc: 600, // Nível (Centro) - Ajustado para Osso/Dente
    ww: 2000, // Janela (Largura) - Ajustado para contraste
    minPixel: -1000,
    maxPixel: 3000
};

// Configurações de espessura
var planeSettings = {
    axial: { thickness: 1.0 },
    coronal: { thickness: 1.0 },
    sagittal: { thickness: 1.0 },
    oblique: { thickness: 1.0 }
};

// Helper: Viewport IDs
var viewportIds = ['endo-axial', 'endo-coronal', 'endo-sagittal'];

// Timer Idle
let idle;

// ==========================================================
// 🌀 FUNÇÕES DE INICIALIZAÇÃO E UI
// ==========================================================

function toggleLinearMeasure() {
    disableAllToolsEndo();

    const ids = ['endo-axial', 'endo-coronal', 'endo-sagittal'];

    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;

        cornerstoneTools.setToolActiveForElement(el, 'Length', {
            mouseButtonMask: 1,
            isTouchActive: true
        });
    });

    highlightToolButton('📏');
}

function toggleCurveMeasure() {
    disableAllToolsEndo();

    const ids = ['endo-axial', 'endo-coronal', 'endo-sagittal'];

    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;

        cornerstoneTools.setToolActiveForElement(el, 'FreehandRoi', {
            mouseButtonMask: 1,
            isTouchActive: true
        });
    });

    highlightToolButton('〰️');
}

function disableAllToolsEndo() {
    const ids = ['endo-axial', 'endo-coronal', 'endo-sagittal'];

    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;

        try { cornerstoneTools.setToolDisabledForElement(el, 'Length'); } catch (e) {}
        try { cornerstoneTools.setToolDisabledForElement(el, 'FreehandRoi'); } catch (e) {}
        try { cornerstoneTools.setToolDisabledForElement(el, 'Wwwc'); } catch (e) {}
        try { cornerstoneTools.setToolDisabledForElement(el, 'StackScroll'); } catch (e) {}
    });
}

function highlightToolButton(icon) {
    document.querySelectorAll('.btn-ios-tool').forEach(b => b.classList.remove('active-tool'));

    document.querySelectorAll('.btn-ios-tool').forEach(b => {
        if (b.innerText.includes(icon)) b.classList.add('active-tool');
    });
}

// --- LOGICA DE INTERFACE ---
function toggleLeft() {
    document.getElementById('groupLeft').classList.toggle('active');
    document.getElementById('groupRight').classList.remove('active');
    document.querySelector('.fab-main').classList.remove('open');
}

function toggleRight() {
    const group = document.getElementById('groupRight');
    const btn = document.querySelector('.fab-main');
    group.classList.toggle('active');
    btn.classList.toggle('open');
    document.getElementById('groupLeft').classList.remove('active');
}

function closePopups() {
    document.getElementById('groupLeft').classList.remove('active');
    document.getElementById('groupRight').classList.remove('active');
    document.querySelector('.fab-main').classList.remove('open');
}

function switchTab(id, btn) {
    document.querySelectorAll('.module-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.dock-item').forEach(b => b.classList.remove('active'));
    document.getElementById('tab-' + id).classList.add('active');
    btn.classList.add('active');
    movePill(btn);

    // Ao mudar de aba, sempre feche os popups FAB para evitar estados inconsistentes
    closePopups();

    // Regra da Dock:
    if (id === 'endo') {
        setDockVisibility(false);
        window.__dockShownInEndoByHotspot = false;

        ensureEndoMPRIsReadyMobile();
    } else {
        // Em qualquer outra aba, a dock volta ao comportamento normal (visível ao interagir)
        setDockVisibility(true);
        window.__dockShownInEndoByHotspot = false;
    }

    // Reinicia o timer com a regra atual (ENDO diferente)
    resetTimer();
}


function movePill(target) {
    const pill = document.getElementById('dock-pill-green');
    pill.style.width = target.offsetWidth + 'px';
    pill.style.transform = `translateX(${target.offsetLeft - 4}px)`;
    pill.style.opacity = '1';
}

function resetTimer() {
    const dock = document.getElementById('dockNav');
    const gL = document.getElementById('groupLeft');
    const gR = document.getElementById('groupRight');

    const endoIsActive = document.getElementById('tab-endo') && document.getElementById('tab-endo').classList.contains('active');
    const dockWasShownByHotspot = !!window.__dockShownInEndoByHotspot;

    // Sempre mostra os FABs quando há interação (igual ao seu comportamento original)
    [gL, gR].forEach(el => {
        el.classList.remove('hidden');
        el.classList.remove('moved');
    });

    // A Dock se comporta diferente na ENDO:
    if (!endoIsActive) {
        dock.classList.remove('hidden');
    } else {
        if (dockWasShownByHotspot) {
            dock.classList.remove('hidden');
        } else {
            dock.classList.add('hidden');
        }
    }

    clearTimeout(idle);

    idle = setTimeout(() => {
        // comportamento original: esconde a dock e move FABs após inatividade
        dock.classList.add('hidden');
        gL.classList.add('moved');
        gR.classList.add('moved');
        closePopups();

        // se estiver na ENDO, ao entrar em idle voltamos ao estado "dock escondida"
        if (endoIsActive) {
            window.__dockShownInEndoByHotspot = false;
        }
    }, 4000);
}


function setDockVisibility(shouldShow) {
    const dock = document.getElementById('dockNav');
    if (!dock) return;

    if (shouldShow) {
        dock.classList.remove('hidden');
    } else {
        dock.classList.add('hidden');
    }
}

function toggleDockFromEndoHotspot(event) {
    // Impede que o clique propague para o #app-viewport (closePopups)
    if (event) {
        if (event.preventDefault) event.preventDefault();
        if (event.stopPropagation) event.stopPropagation();
    }

    const endoTab = document.getElementById('tab-endo');
    const endoIsActive = !!(endoTab && endoTab.classList.contains('active'));
    if (!endoIsActive) return;

    const dock = document.getElementById('dockNav');
    if (!dock) return;

    // Alterna visibilidade
    const isHiddenNow = dock.classList.contains('hidden');
    if (isHiddenNow) {
        dock.classList.remove('hidden');
        window.__dockShownInEndoByHotspot = true;
    } else {
        dock.classList.add('hidden');
        window.__dockShownInEndoByHotspot = false;
    }

    // Reinicia o timer para manter consistência visual
    resetTimer();
}

// ==========================================================
// ⚙️ MOTOR DICOM (SETUP E HANDLERS)
// ==========================================================

// Configuração Inicial do Cornerstone e Tools
cornerstoneWADOImageLoader.external.cornerstone = cornerstone;
cornerstoneWADOImageLoader.external.dicomParser = dicomParser;
cornerstoneTools.external.cornerstone = cornerstone;
cornerstoneTools.external.cornerstoneMath = cornerstoneMath;
cornerstoneTools.external.Hammer = Hammer;

const config = {
    maxWebWorkers: navigator.hardwareConcurrency || 4,
    startWebWorkersOnDemand: true,
    webWorkerPath: 'https://unpkg.com/cornerstone-wado-image-loader@3.3.1/dist/cornerstoneWADOImageLoaderWebWorker.min.js',
    taskConfiguration: {
        'decodeTask': {
            initializeCodecsOnStartup: true,
            usePDFJS: false,
            strict: false
        }
    }
};

// Esta linha abaixo é crucial para dizer ao WADO onde estão os Codecs
cornerstoneWADOImageLoader.external.cornerstone = cornerstone;

cornerstoneWADOImageLoader.webWorkerManager.initialize({
    ...config,
    // Passamos o caminho dos codecs dentro da inicialização também para garantir
    codecsPath: 'https://unpkg.com/cornerstone-wado-image-loader@3.3.1/dist/cornerstoneWADOImageLoaderCodecs.min.js'
});

// Inicializa Tools com suporte a Touch
cornerstoneTools.init({ showSVGCursors: false, touchEnabled: true });

// Adiciona as ferramentas ao sistema
cornerstoneTools.addTool(cornerstoneTools.LengthTool);
cornerstoneTools.addTool(cornerstoneTools.FreehandRoiTool);
cornerstoneTools.addTool(cornerstoneTools.PanMultiTouchTool);
cornerstoneTools.addTool(cornerstoneTools.ZoomTouchPinchTool);
cornerstoneTools.addTool(cornerstoneTools.StackScrollTool);
cornerstoneTools.addTool(cornerstoneTools.WwwcTool);

// Função que recebe o arquivo do HTML
function handleMobileFiles(fileList) {
    // UI Update
    const loadText = document.querySelector('#loading h1');
    if (loadText) loadText.innerText = "Processando...";

    const files = Array.from(fileList);
    const zipFile = files.find(f => f.name.toLowerCase().endsWith('.zip'));

    if (zipFile) {
        handleMobileZip(zipFile);
    } else {
        processMobileFileList(files);
    }
}

// Processa ZIP (Lógica Desktop portada)
async function handleMobileZip(file) {
    try {
        const zip = await JSZip.loadAsync(file);
        const promises = [];
        const names = [];

        zip.forEach((relativePath, zipEntry) => {
            if (!zipEntry.dir && !zipEntry.name.startsWith('__') && !zipEntry.name.endsWith('.DS_Store')) {
                promises.push(zipEntry.async('blob'));
                names.push(zipEntry.name);
            }
        });

        const blobs = await Promise.all(promises);
        const fileObjects = blobs.map((blob, i) => {
            blob.name = names[i];
            return blob;
        });

        processMobileFileList(fileObjects);
    } catch (err) {
        alert("Erro no ZIP: " + err.message);
    }
}

// Ordena e Prepara Imagens
function processMobileFileList(files) {
    const validFiles = files.filter(f => !f.name.startsWith('.') && f.size > 0);
    if (validFiles.length === 0) return;

    // Ordenação Numérica/Alfabética
    validFiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    const imageIds = validFiles.map(f => cornerstoneWADOImageLoader.wadouri.fileManager.add(f));

    if (imageIds.length > 0) {
        loadMobileStack(imageIds);
    }
}

// Carrega na Tela (Axial)
function loadMobileStack(imageIds) {
    // SELECIONA O ELEMENTO CORRETO DO SEU HTML (O PRIMEIRO VIEWPORT)
    const element = document.querySelector('#tab-axial .viewport-element');

    cornerstone.enable(element);

    cornerstone.loadImage(imageIds[0]).then(image => {
        mobileStack.imageIds = imageIds;
        mainStackIds = imageIds;

        // Exibe imagem
        cornerstone.displayImage(element, image);

        // Define Stack
        const stackState = { currentImageIdIndex: 0, imageIds: imageIds };
        cornerstoneTools.addStackStateManager(element, ['stack']);
        cornerstoneTools.addToolState(element, 'stack', stackState);

        // Ativa Gestos (1 dedo scroll, 2 dedos zoom/pan)
        cornerstoneTools.setToolActive('StackScroll', { mouseButtonMask: 1, isTouchActive: true });
        cornerstoneTools.setToolActive('PanMultiTouch', {});
        cornerstoneTools.setToolActive('ZoomTouchPinch', {});

        // Conecta o Slider Visual
        setupMobileSlider(element, imageIds.length);
        element.addEventListener('cornerstoneimagerendered', onImageRenderedMobile);

        // Fecha o Loading
        document.getElementById('loading').style.display = 'none';
        cornerstone.resize(element);
        setDockVisibility(true);
        window.__dockShownInEndoByHotspot = false;
        resetTimer();

    }).catch(err => alert("Erro: " + err.message));
}

// ==========================================================
// 🧠 buildVolumeMobile (PORTADO DO DESKTOP)
// Constrói volumeData + volumeMeta a partir de mainStackIds
// ==========================================================
async function buildVolumeMobile() {
    if (!mainStackIds || mainStackIds.length < 2) {
        throw new Error("Necessário pelo menos 2 imagens.");
    }

    const loadingText = document.querySelector('#loading h1');
    if (loadingText) loadingText.innerText = "Gerando Volume 3D...";

    // 1. Carrega imagens
    const imagePromises = mainStackIds.map(imageId => cornerstone.loadAndCacheImage(imageId));
    let images = await Promise.all(imagePromises);

    // 2. Metadados
    const ref = images[Math.floor(images.length / 2)];
    images = images.filter(img => img.rows === ref.rows && img.columns === ref.columns);

    volumeMeta.x = ref.columns;
    volumeMeta.y = ref.rows;
    volumeMeta.z = images.length;

    let spacingXY = ref.columnPixelSpacing || ref.rowPixelSpacing || 1.0;
    let spacingZ = ref.sliceThickness || spacingXY;

    if (images[0].imagePositionPatient && images[1].imagePositionPatient) {
        const z0 = parseFloat(images[0].imagePositionPatient[2]);
        const z1 = parseFloat(images[1].imagePositionPatient[2]);
        if (!isNaN(z0) && !isNaN(z1)) spacingZ = Math.abs(z1 - z0);
    }
    if (spacingZ < 0.01 || spacingZ > 5.0) spacingZ = spacingXY;

    volumeMeta.pixelSpacing = spacingXY;
    volumeMeta.sliceThickness = spacingZ;

    // Centraliza a mira
    crosshairState.x = Math.floor(volumeMeta.x / 2);
    crosshairState.y = Math.floor(volumeMeta.y / 2);
    crosshairState.z = Math.floor(volumeMeta.z / 2);

    // 3. Preenche Volume
    const totalSize = volumeMeta.x * volumeMeta.y * volumeMeta.z;
    volumeData = new Int16Array(totalSize);

    const slope = ref.slope !== undefined ? ref.slope : 1;
    const intercept = ref.intercept !== undefined ? ref.intercept : 0;

    let gMin = Infinity, gMax = -Infinity;

    for (let z = 0; z < volumeMeta.z; z++) {
        const pixelData = images[z].getPixelData();
        const offset = z * volumeMeta.x * volumeMeta.y;

        for (let i = 0; i < pixelData.length; i++) {
            let val = (pixelData[i] * slope) + intercept;
            if (val > 32767) val = 32767;
            if (val < -32768) val = -32768;

            volumeData[offset + i] = val;

            if (val < gMin) gMin = val;
            if (val > gMax) gMax = val;
        }
    }

    volumeMeta.min = gMin;
    volumeMeta.max = gMax;

    // --- CORREÇÃO DE BRILHO (PRESET DENTAL) ---
    // Valores fixos funcionam melhor que automáticos para Dental
    safeState.minPixel = gMin;
    safeState.maxPixel = gMax;
    safeState.wc = 600; // Centro no osso
    safeState.ww = 2000; // Contraste amplo para ver dente e osso

    console.log(`[MOBILE] Volume Criado. Preset WC:${safeState.wc} WW:${safeState.ww}`);
    return true;
}

// ==========================================================
// 🧩 ImageLoader "mpr:" (IGUAL AO DESKTOP)
// Gera imagens: mpr:axial:i, mpr:coronal:i, mpr:sagittal:i
// ==========================================================
cornerstone.registerImageLoader('mpr', (imageId) => {
    if (!volumeData) {
        return { promise: Promise.reject("Volume não carregado"), cancelFn: () => {} };
    }

    // Formato: mpr:plane:index (ex: mpr:axial:150)
    const parts = imageId.split(':');
    const plane = parts[1];
    const index = parseInt(parts[2]);

    let width, height;

    // Define dimensões baseadas no plano
    if (plane === 'axial') {
        width = volumeMeta.x;
        height = volumeMeta.y;
    } else if (plane === 'coronal') {
        width = volumeMeta.x;
        height = volumeMeta.z;
    } else if (plane === 'sagittal') {
        width = volumeMeta.y;
        height = volumeMeta.z;
    }

    const generatePixels = () => {
        const data = new Int16Array(width * height);

        // Função auxiliar segura para pegar voxel
        const getVoxel = (x, y, z) => {
            if (x < 0 || x >= volumeMeta.x || y < 0 || y >= volumeMeta.y || z < 0 || z >= volumeMeta.z) return -1000;
            return volumeData[z * volumeMeta.x * volumeMeta.y + y * volumeMeta.x + x];
        };

        for (let h = 0; h < height; h++) {
            for (let w = 0; w < width; w++) {
                let val = -1000;

                // Mapeamento de coordenadas (Lógica do Desktop)
                if (plane === 'axial') {
                    // Axial: Z fixo (index), W=X, H=Y
                    val = getVoxel(w, h, index);
                } else if (plane === 'coronal') {
                    // Coronal: Y fixo (index), W=X, H=Z (invertido visualmente)
                    const z = (volumeMeta.z - 1) - h;
                    val = getVoxel(w, index, z);
                } else if (plane === 'sagittal') {
                    // Sagital: X fixo (index), W=Y, H=Z (invertido visualmente)
                    const z = (volumeMeta.z - 1) - h;
                    val = getVoxel(index, w, z);
                }

                data[h * width + w] = val;
            }
        }
        return data;
    };

    return {
        promise: Promise.resolve({
            imageId: imageId,
            minPixelValue: volumeMeta.min,
            maxPixelValue: volumeMeta.max,
            slope: 1.0,
            intercept: 0,
            windowCenter: safeState.wc,
            windowWidth: safeState.ww,
            rows: height,
            columns: width,
            height: height,
            width: width,
            columnPixelSpacing: volumeMeta.pixelSpacing,
            rowPixelSpacing: (plane === 'axial') ? volumeMeta.pixelSpacing : volumeMeta.sliceThickness,
            invert: false,
            sizeInBytes: width * height * 2,
            getPixelData: generatePixels
        }),
        cancelFn: () => {}
    };
});


// Configura o Slider
function setupMobileSlider(element, total) {
    const slider = document.querySelector('#tab-axial input[type=range]');
    const txt = document.querySelector('#tab-axial .slice-info span');

    if (slider) {
        slider.min = 0;
        slider.max = total - 1;
        slider.value = 0;

        // 1. BLOQUEIO DA DOCK-BAR (Mantido)
        const stopPropagation = (e) => e.stopPropagation();
        slider.addEventListener('touchstart', stopPropagation, { passive: false });
        slider.addEventListener('touchmove', stopPropagation, { passive: false });
        slider.addEventListener('touchend', stopPropagation, { passive: false });

        // 2. LÓGICA DE MOVIMENTO "FORÇA BRUTA"
        slider.oninput = function() {
            const newIndex = parseInt(this.value);

            // Atualiza texto visualmente na hora
            if (txt) txt.innerText = `${newIndex + 1} / ${total}`;

            // Segurança: Verifica se temos as imagens salvas
            if (!mobileStack.imageIds || mobileStack.imageIds.length === 0) return;

            // Pega o ID da imagem alvo
            const targetImageId = mobileStack.imageIds[newIndex];

            // FORÇA O CARREGAMENTO IMEDIATO
            cornerstone.loadAndCacheImage(targetImageId).then(image => {
                cornerstone.displayImage(element, image);

                // IMPORTANTE: Avisa a ferramenta de Scroll que mudamos de lugar manualmente
                // Se não fizer isso, ao tocar na tela, a imagem pula de volta para a antiga
                const stackState = cornerstoneTools.getToolState(element, 'stack');
                if (stackState && stackState.data && stackState.data[0]) {
                    stackState.data[0].currentImageIdIndex = newIndex;
                }
            });
        };
    }

    if (txt) txt.innerText = `1 / ${total}`;
}

// Sincroniza Slider quando a imagem muda
function onImageRenderedMobile(e) {
    const eventData = e.detail;

    // Pega o estado atual da pilha (qual corte está sendo visto)
    const toolData = cornerstoneTools.getToolState(eventData.element, 'stack');

    if (toolData && toolData.data && toolData.data.length) {
        const stack = toolData.data[0];
        const currentIndex = stack.currentImageIdIndex;
        const total = stack.imageIds.length;

        // Seleciona os elementos visuais da aba AXIAL
        const slider = document.querySelector('#tab-axial input[type=range]');
        const txt = document.querySelector('#tab-axial .slice-info span');

        // Sincroniza: Se o índice da imagem mudou, move a bolinha do slider
        if (slider && parseInt(slider.value) !== currentIndex) {
            slider.value = currentIndex;
        }

        // Atualiza o texto (ex: 15 / 300)
        if (txt) {
            txt.innerText = `${currentIndex + 1} / ${total}`;
        }
    }
}

// ==========================================================
// 🧠 ENDO (MPR) - Inicialização dos 3 viewports no MOBILE
// ==========================================================
async function initEndoMPRViewportsMobile() {
    if (!volumeData) {
        await buildVolumeMobile();
    }

    const viewports = [
        { id: 'endo-axial', plane: 'axial', max: volumeMeta.z },
        { id: 'endo-coronal', plane: 'coronal', max: volumeMeta.y },
        { id: 'endo-sagittal', plane: 'sagittal', max: volumeMeta.x }
    ];

    const wwwcSync = new cornerstoneTools.Synchronizer('cornerstoneimagerendered', cornerstoneTools.wwwcSynchronizer);

    for (let vp of viewports) {
        const element = document.getElementById(vp.id);
        try { cornerstone.enable(element); } catch (e) {}

        const imageIds = Array.from({ length: vp.max }, (_, i) => `mpr:${vp.plane}:${i}`);

        let initialSlice = 0;
        if (vp.plane === 'axial') initialSlice = crosshairState.z;
        if (vp.plane === 'coronal') initialSlice = crosshairState.y;
        if (vp.plane === 'sagittal') initialSlice = crosshairState.x;

        const image = await cornerstone.loadImage(imageIds[initialSlice]);
        cornerstone.displayImage(element, image);

        const stack = { currentImageIdIndex: initialSlice, imageIds: imageIds };
        cornerstoneTools.addStackStateManager(element, ['stack']);
        cornerstoneTools.addToolState(element, 'stack', stack);

        // --- Ferramentas Iniciais ---
        cornerstoneTools.addToolForElement(element, cornerstoneTools.WwwcTool);
        cornerstoneTools.addToolForElement(element, cornerstoneTools.ZoomTouchPinchTool);
        cornerstoneTools.addToolForElement(element, cornerstoneTools.PanMultiTouchTool);

        // Define Zoom (2 dedos) e WWWC (1 dedo) como padrão
        cornerstoneTools.setToolActiveForElement(element, 'ZoomTouchPinch', {});
        cornerstoneTools.setToolActiveForElement(element, 'Wwwc', { mouseButtonMask: 1, isTouchActive: true });
        // ✅ Captura (prioridade máxima) para pegar toque nas bolinhas do oblíquo
        element.addEventListener('touchstart', onObliqueTouchStartCapture, { passive: false, capture: true });
        element.addEventListener('touchmove', onObliqueTouchMoveCapture, { passive: false, capture: true });
        element.addEventListener('touchend', onObliqueTouchEndCapture, { passive: false, capture: true });


        // --- Ouvinte de Desenho da Mira ---
        // Ele fica sempre ativo, mas só desenha se 'isCrosshairActive' for true
        element.removeEventListener('cornerstoneimagerendered', onMobileMPRImageRendered);
        element.addEventListener('cornerstoneimagerendered', onMobileMPRImageRendered);

        element.addEventListener('click', function() {
            if (!window.isObliqueModeActive) return;
            // HQ quando usuário clica
            renderAllObliqueHighQuality();
        });

        // Configura o slider
        const slider = element.querySelector('input[type=range]');
        if (slider) {
            slider.min = 0;
            slider.max = vp.max - 1;
            slider.value = initialSlice;

            slider.oninput = function() {
                const val = parseInt(this.value);
                if (vp.plane === 'axial') crosshairState.z = val;
                if (vp.plane === 'coronal') crosshairState.y = val;
                if (vp.plane === 'sagittal') crosshairState.x = val;
                synchronizeMobileViews();
            };

            const stop = (e) => e.stopPropagation();
            slider.addEventListener('touchstart', stop, { passive: false });
            slider.addEventListener('touchmove', stop, { passive: false });
        }

        wwwcSync.add(element);
        cornerstone.resize(element);
    } // Fim Loop

    isEndoMPRInitialized = true;
    synchronizeMobileViews();
}


// ✅ Gatilho: quando entrar na aba ENDO, inicializa 1 vez
async function ensureEndoMPRIsReadyMobile() {
    if (isEndoMPRInitialized) {
        // Só garante resize
        document.querySelectorAll('#tab-endo .viewport-element').forEach(el => {
            try { cornerstone.resize(el, true); } catch (e) {}
        });
        return;
    }

    if (!mobileStack || !mobileStack.imageIds || mobileStack.imageIds.length < 2) {
        alert("Abra um exame primeiro.");
        return;
    }

    // Fonte do volume (igual ao desktop)
    mainStackIds = mobileStack.imageIds;

    try {
        await initEndoMPRViewportsMobile();
    } catch (error) {
        console.error(error);
        alert("Erro ao inicializar ENDO/MPR: " + error.message);
    }
}

function synchronizeMobileViews() {
    // Definição dos elementos e qual eixo do crosshairState controla o corte deles
    const configs = [
        { id: 'endo-axial', targetSlice: crosshairState.z, max: volumeMeta.z },
        { id: 'endo-coronal', targetSlice: crosshairState.y, max: volumeMeta.y },
        { id: 'endo-sagittal', targetSlice: crosshairState.x, max: volumeMeta.x }
    ];

    configs.forEach(conf => {
        const el = document.getElementById(conf.id);
        if (!el) return;

        // 1. Atualiza Slider Visual
        const slider = el.querySelector('input[type=range]');
        const text = el.querySelector('.slice-info span');
        const safeIndex = Math.max(0, Math.min(Math.round(conf.targetSlice), conf.max - 1));

        if (slider) slider.value = safeIndex;
        if (text) text.innerText = `${safeIndex + 1} / ${conf.max}`;

        // 2. Atualiza a Imagem (Scroll)
        const stackData = cornerstoneTools.getToolState(el, 'stack');
        if (stackData && stackData.data && stackData.data[0]) {
            const stack = stackData.data[0];

            // Só carrega se mudou o índice
            if (stack.currentImageIdIndex !== safeIndex) {
                // Carrega a imagem do novo índice
                cornerstone.loadAndCacheImage(stack.imageIds[safeIndex]).then(image => {
                    stack.currentImageIdIndex = safeIndex;
                    cornerstone.displayImage(el, image);
                });
            } else {
                // Se a imagem é a mesma, apenas redesenha para atualizar a posição da linha da mira
                cornerstone.updateImage(el);
            }
        }
    });
}

function onMobileMPRImageRendered(e) {
    if (!isCrosshairActive || !volumeData) return;

    const eventData = e.detail;
    const ctx = eventData.canvasContext;
    const element = eventData.element;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.85;

    let xCanvas, yCanvas;
    let colorV, colorH;

    // Centro em canvas (igual ao seu)
    if (element.id === 'endo-axial') {
        const coords = cornerstone.pixelToCanvas(element, { x: crosshairState.x, y: crosshairState.y });
        xCanvas = coords.x;
        yCanvas = coords.y;

        // Axial: Sagital = verde, Coronal = azul
        colorV = '#34C759'; // Sagital
        colorH = '#007AFF'; // Coronal
    } else if (element.id === 'endo-coronal') {
        const zInverted = (volumeMeta.z - 1) - crosshairState.z;
        const coords = cornerstone.pixelToCanvas(element, { x: crosshairState.x, y: zInverted });
        xCanvas = coords.x;
        yCanvas = coords.y;

        // Coronal: Sagital = verde, Axial = vermelho
        colorV = '#34C759'; // Sagital
        colorH = '#ff4757'; // Axial
    } else if (element.id === 'endo-sagittal') {
        const zInverted = (volumeMeta.z - 1) - crosshairState.z;
        const coords = cornerstone.pixelToCanvas(element, { x: crosshairState.y, y: zInverted });
        xCanvas = coords.x;
        yCanvas = coords.y;

        // Sagittal: Coronal = azul, Axial = vermelho
        colorV = '#007AFF'; // Coronal
        colorH = '#ff4757'; // Axial
    }

    if (xCanvas === undefined) return;

    const enabled = cornerstone.getEnabledElement(element);
    if (!enabled || !enabled.canvas) return;

    const w = enabled.canvas.width;
    const h = enabled.canvas.height;

    // ==========================================================
    // 🌀 OBLÍQUO: mantém as CORES ORIGINAIS por eixo/plano
    // ==========================================================
    if (window.isObliqueModeActive) {
        const angle = getObliqueAngleForViewport(element.id);

        let colorVertical;
        let colorHorizontal;

        if (element.id === 'endo-axial') {
            colorVertical = '#34C759';
            colorHorizontal = '#007AFF';
        } else if (element.id === 'endo-coronal') {
            colorVertical = '#34C759';
            colorHorizontal = '#ff4757';
        } else if (element.id === 'endo-sagittal') {
            colorVertical = '#007AFF';
            colorHorizontal = '#ff4757';
        }

        // A linha "vertical" do padrão rotaciona por angle
        drawRotatedLine(ctx, xCanvas, yCanvas, angle, w, h, colorVertical);

        // A linha "horizontal" do padrão é sempre perpendicular
        drawRotatedLine(ctx, xCanvas, yCanvas, angle + Math.PI / 2, w, h, colorHorizontal);

        // Centro
        ctx.beginPath();
        ctx.strokeStyle = '#fff';
        ctx.arc(xCanvas, yCanvas, 5, 0, 2 * Math.PI);
        ctx.stroke();

        // Handles nas pontas das linhas rotacionadas
        drawObliqueHandles(ctx, element, xCanvas, yCanvas, angle, w, h);

        return;
    }

    // ==========================================================
    // ✅ MODO NORMAL (SEU ORIGINAL)
    // ==========================================================
    if (element.id === 'endo-axial') {
        // vertical verde / horizontal azul
        ctx.beginPath();
        ctx.strokeStyle = '#34C759';
        ctx.moveTo(xCanvas, 0);
        ctx.lineTo(xCanvas, h);
        ctx.stroke();

        ctx.beginPath();
        ctx.strokeStyle = '#007AFF';
        ctx.moveTo(0, yCanvas);
        ctx.lineTo(w, yCanvas);
        ctx.stroke();
    } else if (element.id === 'endo-coronal') {
        // vertical verde / horizontal vermelho
        ctx.beginPath();
        ctx.strokeStyle = '#34C759';
        ctx.moveTo(xCanvas, 0);
        ctx.lineTo(xCanvas, h);
        ctx.stroke();

        ctx.beginPath();
        ctx.strokeStyle = '#ff4757';
        ctx.moveTo(0, yCanvas);
        ctx.lineTo(w, yCanvas);
        ctx.stroke();
    } else if (element.id === 'endo-sagittal') {
        // vertical azul / horizontal vermelho
        ctx.beginPath();
        ctx.strokeStyle = '#007AFF';
        ctx.moveTo(xCanvas, 0);
        ctx.lineTo(xCanvas, h);
        ctx.stroke();

        ctx.beginPath();
        ctx.strokeStyle = '#ff4757';
        ctx.moveTo(0, yCanvas);
        ctx.lineTo(w, yCanvas);
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.strokeStyle = '#fff';
    ctx.arc(xCanvas, yCanvas, 5, 0, 2 * Math.PI);
    ctx.stroke();
}


function getFixedCrosshairColorsForViewport(viewportId) {
    // Retorna SEMPRE as mesmas cores do modo mira normal
    if (viewportId === 'endo-axial') {
        return { lineA: '#34C759', lineB: '#007AFF' }; // Sagital (verde), Coronal (azul)
    }
    if (viewportId === 'endo-coronal') {
        return { lineA: '#34C759', lineB: '#ff4757' }; // Sagital (verde), Axial (vermelho)
    }
    // endo-sagittal
    return { lineA: '#007AFF', lineB: '#ff4757' }; // Coronal (azul), Axial (vermelho)
}


function getObliqueAngleForViewport(viewportId) {
    // Mantém sincronizado:
    // - Axial usa yaw
    // - Coronal usa roll
    // - Sagittal usa pitch
    if (viewportId === 'endo-axial') return obliqueOrientation.yaw;
    if (viewportId === 'endo-coronal') return obliqueOrientation.roll;
    if (viewportId === 'endo-sagittal') return obliqueOrientation.pitch;
    return 0;
}


function drawRotatedLine(ctx, cx, cy, angle, canvasWidth, canvasHeight, color) {
    const len = Math.max(canvasWidth, canvasHeight) * 2;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;

    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.moveTo(cx - dx, cy - dy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
}



// Função para INICIAR o arrastar da mira
function startCrosshairDrag(e) {
    if (!isCrosshairActive) return;
    if (e && e.cancelable) e.preventDefault();

    isDraggingCrosshair = true;
    const element = e.currentTarget;

    // Pega o toque/mouse
    const touchPoint = (e.type && e.type.startsWith('touch')) ? e.touches[0] : e;
    if (!touchPoint) return;

    // Converte page -> pixel do cornerstone
    const touchCoords = cornerstone.pageToPixel(element, touchPoint.pageX, touchPoint.pageY);
    if (!touchCoords) return;

    // Offset entre toque e centro da mira (dependendo do plano)
    if (element.id === 'endo-axial') {
        crosshairDragOffset.x = touchCoords.x - crosshairState.x;
        crosshairDragOffset.y = touchCoords.y - crosshairState.y;

    } else if (element.id === 'endo-coronal') {
        const zInverted = (volumeMeta.z - 1) - crosshairState.z;
        crosshairDragOffset.x = touchCoords.x - crosshairState.x;
        crosshairDragOffset.y = touchCoords.y - zInverted;

    } else if (element.id === 'endo-sagittal') {
        const zInverted = (volumeMeta.z - 1) - crosshairState.z;
        crosshairDragOffset.x = touchCoords.x - crosshairState.y;
        crosshairDragOffset.y = touchCoords.y - zInverted;
    }
}



// Função para MOVER a mira durante o arrastar
function moveCrosshair(e) {
    if (!isCrosshairActive || !isDraggingCrosshair) return;
    if (e.cancelable) e.preventDefault();

    const element = e.currentTarget;

    // Pega a posição atual do dedo
    const touch = e.type.startsWith('touch') ? e.touches[0] : e;
    const touchCoords = cornerstone.pageToPixel(element, touch.pageX, touch.pageY);

    // Calcula a nova posição da mira aplicando o offset salvo
    const newCrosshairX = touchCoords.x - crosshairDragOffset.x;
    const newCrosshairY = touchCoords.y - crosshairDragOffset.y;

    // Atualiza o estado global (crosshairState)
    if (element.id === 'endo-axial') {
        crosshairState.x = newCrosshairX;
        crosshairState.y = newCrosshairY;
    } else if (element.id === 'endo-coronal') {
        crosshairState.x = newCrosshairX;
        crosshairState.z = (volumeMeta.z - 1) - newCrosshairY;
    } else if (element.id === 'endo-sagittal') {
        crosshairState.y = newCrosshairX;
        crosshairState.z = (volumeMeta.z - 1) - newCrosshairY;
    }

    // Garante que não saia dos limites
    crosshairState.x = Math.max(0, Math.min(crosshairState.x, volumeMeta.x - 1));
    crosshairState.y = Math.max(0, Math.min(crosshairState.y, volumeMeta.y - 1));
    crosshairState.z = Math.max(0, Math.min(crosshairState.z, volumeMeta.z - 1));

    synchronizeMobileViews();
}

// Função para PARAR o arrastar
function stopCrosshairDrag() {
    isDraggingCrosshair = false;
}

// NOVA FUNÇÃO PARA GERENCIAR A MIRA
function toggleCrosshair() {
    isCrosshairActive = !isCrosshairActive;

    const button = document.getElementById('btn-mpr-crosshair');
    const viewportIds = ['endo-axial', 'endo-coronal', 'endo-sagittal'];

    // Garante que o arraste pare mesmo se o dedo sair do canvas
    window.removeEventListener('touchend', stopCrosshairDrag);
    window.removeEventListener('mouseup', stopCrosshairDrag);

    if (isCrosshairActive) {
        window.addEventListener('touchend', stopCrosshairDrag);
        window.addEventListener('mouseup', stopCrosshairDrag);
    }

    if (isCrosshairActive) {
        if (button) button.classList.add('active-tool');

        viewportIds.forEach((id) => {
            const element = document.getElementById(id);
            if (!element) return;

            // ==========================================================
            // ✅ BLOQUEIO TOTAL do brilho/contraste enquanto a mira está ativa
            // (passive ainda pode “vazar” o primeiro gesto em alguns casos)
            // ==========================================================
            try { cornerstoneTools.setToolDisabledForElement(element, 'Wwwc'); } catch (e) {}
            try { cornerstoneTools.setToolDisabledForElement(element, 'StackScroll'); } catch (e) {}

            // Mantém 2 dedos (zoom/pan) funcionando normalmente
            try { cornerstoneTools.setToolActiveForElement(element, 'ZoomTouchPinch', {}); } catch (e) {}
            try { cornerstoneTools.setToolActiveForElement(element, 'PanMultiTouch', {}); } catch (e) {}

            // Conecta a mira (1 dedo)
            element.removeEventListener('touchstart', startCrosshairDrag);
            element.removeEventListener('touchmove', moveCrosshair);
            element.removeEventListener('mousedown', startCrosshairDrag);
            element.removeEventListener('mousemove', moveCrosshair);

            element.addEventListener('touchstart', startCrosshairDrag, { passive: false });
            element.addEventListener('touchmove', moveCrosshair, { passive: false });

            // Desktop (testes)
            element.addEventListener('mousedown', startCrosshairDrag, { passive: false });
            element.addEventListener('mousemove', moveCrosshair, { passive: false });

            cornerstone.updateImage(element);
        });

    } else {
        if (button) button.classList.remove('active-tool');

        viewportIds.forEach((id) => {
            const element = document.getElementById(id);
            if (!element) return;

            // Remove os ouvintes da mira
            element.removeEventListener('touchstart', startCrosshairDrag);
            element.removeEventListener('touchmove', moveCrosshair);
            element.removeEventListener('mousedown', startCrosshairDrag);
            element.removeEventListener('mousemove', moveCrosshair);

            // ==========================================================
            // ✅ VOLTA o brilho/contraste como ferramenta principal (1 dedo)
            // ==========================================================
            try { cornerstoneTools.setToolActiveForElement(element, 'Wwwc', { mouseButtonMask: 1, isTouchActive: true }); } catch (e) {}

            // Mantém 2 dedos também
            try { cornerstoneTools.setToolActiveForElement(element, 'ZoomTouchPinch', {}); } catch (e) {}
            try { cornerstoneTools.setToolActiveForElement(element, 'PanMultiTouch', {}); } catch (e) {}

            cornerstone.updateImage(element);
        });
    }
}


// ==========================================================
// 🌀 OBLÍQUO - UI/INTERAÇÃO
// ==========================================================
function toggleObliqueMode() {
    isObliqueModeActive = !isObliqueModeActive;
    window.isObliqueModeActive = isObliqueModeActive;

    const btn = document.getElementById('btn-mpr-oblique');
    if (btn) {
        if (isObliqueModeActive) btn.classList.add('active-tool');
        else btn.classList.remove('active-tool');
    }

    // ✅ NÃO reduz resolução ao ativar
    window.__obliqueIsDragging = false;

    // Configura os listeners
    if (isObliqueModeActive) {
        viewportIds.forEach(function(id) {
            var element = document.getElementById(id);
            if (!element) return;

            element.addEventListener('touchstart', onObliqueTouchStartCapture, { passive: false, capture: true });
            element.addEventListener('touchmove', onObliqueTouchMoveCapture, { passive: false, capture: true });
            element.addEventListener('touchend', onObliqueTouchEndCapture, { passive: false, capture: true });

            element.addEventListener('mousedown', onObliqueMouseDownCapture, { passive: false, capture: true });
            element.addEventListener('mousemove', onObliqueMouseMoveCapture, { passive: false, capture: true });
            element.addEventListener('mouseup', onObliqueMouseUpCapture, { passive: false, capture: true });

            // Tap/click: força alta resolução
            element.addEventListener('click', onObliqueTapHighQuality, { capture: true });
            element.addEventListener('touchend', onObliqueTapHighQuality, { passive: false, capture: true });
        });

        renderAllObliquePreview();
    } else {
        // Desliga
        synchronizeMobileViews();
    }

    // só força redesenho das linhas/handles
    forceUpdateAllEndoViewports();
}



function hitTestObliqueHandle(elementId, xCanvas, yCanvas) {
    const handles = obliqueHandlesCache[elementId];
    if (!handles) return null;

    const r2 = obliqueHandleRadiusPx * obliqueHandleRadiusPx;

    // prioridade: pontas (giro), depois centro (arrasto)
    const order = [
        { name: 'a1', p: handles.a1 },
        { name: 'a2', p: handles.a2 },
        { name: 'b1', p: handles.b1 },
        { name: 'b2', p: handles.b2 },
        { name: 'center', p: handles.center }
    ];

    for (let i = 0; i < order.length; i++) {
        const p = order[i].p;
        if (dist2(xCanvas, yCanvas, p.x, p.y) <= r2) {
            return order[i].name;
        }
    }
    return null;
}

function getCanvasCoordsFromClient(element, clientX, clientY) {
    const enabled = cornerstone.getEnabledElement(element);
    if (!enabled || !enabled.canvas) return null;

    const canvas = enabled.canvas;
    const rect = canvas.getBoundingClientRect();

    const xCanvas = (clientX - rect.left) * (canvas.width / rect.width);
    const yCanvas = (clientY - rect.top) * (canvas.height / rect.height);

    return { xCanvas, yCanvas };
}

// ==========================================================
// 🌀 Desenha bolinhas nas extremidades das linhas
// Recebe o xCanvas/yCanvas do centro (mesmo centro da mira)
// ==========================================================
function drawObliqueHandles(ctx, element, xCanvas, yCanvas, angle, w, h) {
    const colors = getFixedCrosshairColorsForViewport(element.id);

    // ✅ controle fino: recuo das bolinhas pra dentro
    const HANDLE_INSET_PX = 22; // "UM POUCO" para dentro (ajuste 18~28 se quiser)

    // Linha A (angle) e Linha B (angle + 90)
    const a = computeLineEndpointsInset(xCanvas, yCanvas, angle, w, h, HANDLE_INSET_PX);
    const b = computeLineEndpointsInset(xCanvas, yCanvas, angle + Math.PI / 2, w, h, HANDLE_INSET_PX);

    // Salva cache para hit-test (se você já usa)
    const handles = {
        center: { x: xCanvas, y: yCanvas },
        a1: { x: a.x1, y: a.y1 },
        a2: { x: a.x2, y: a.y2 },
        b1: { x: b.x1, y: b.y1 },
        b2: { x: b.x2, y: b.y2 }
    };
    if (typeof obliqueHandlesCache !== 'undefined') {
        obliqueHandlesCache[element.id] = handles;
    }

    // =========================
    // ✅ DESENHA AS LINHAS (cores FIXAS)
    // =========================
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.8;

    // Linha A
    ctx.beginPath();
    ctx.strokeStyle = colors.lineA;
    ctx.moveTo(a.x1, a.y1);
    ctx.lineTo(a.x2, a.y2);
    ctx.stroke();

    // Linha B
    ctx.beginPath();
    ctx.strokeStyle = colors.lineB;
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();

    // Centro
    ctx.beginPath();
    ctx.strokeStyle = '#ffffff';
    ctx.arc(xCanvas, yCanvas, 5, 0, Math.PI * 2);
    ctx.stroke();

    // =========================
    // ✅ DESENHA AS BOLAS (um pouco para dentro)
    // =========================
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;

    [handles.a1, handles.a2, handles.b1, handles.b2].forEach(function(p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    });

    // bola central (arrasto livre)
    ctx.beginPath();
    ctx.arc(handles.center.x, handles.center.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
}



function computeLineEndpointsInset(cx, cy, angle, w, h, insetPx) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    const candidates = [];

    // x = 0
    if (Math.abs(dx) > 1e-6) {
        let t = (0 - cx) / dx;
        let y = cy + t * dy;
        if (y >= 0 && y <= h) candidates.push({ t: t, x: 0, y: y });
    }
    // x = w
    if (Math.abs(dx) > 1e-6) {
        let t = (w - cx) / dx;
        let y = cy + t * dy;
        if (y >= 0 && y <= h) candidates.push({ t: t, x: w, y: y });
    }
    // y = 0
    if (Math.abs(dy) > 1e-6) {
        let t = (0 - cy) / dy;
        let x = cx + t * dx;
        if (x >= 0 && x <= w) candidates.push({ t: t, x: x, y: 0 });
    }
    // y = h
    if (Math.abs(dy) > 1e-6) {
        let t = (h - cy) / dy;
        let x = cx + t * dx;
        if (x >= 0 && x <= w) candidates.push({ t: t, x: x, y: h });
    }

    if (candidates.length < 2) {
        return { x1: cx, y1: cy, x2: cx, y2: cy };
    }

    candidates.sort(function(p, q) { return p.t - q.t; });
    const p1 = candidates[0];
    const p2 = candidates[candidates.length - 1];

    // ✅ aplica inset: puxa cada ponto para dentro, em direção ao centro
    const i1 = insetTowardCenter(p1.x, p1.y, cx, cy, insetPx);
    const i2 = insetTowardCenter(p2.x, p2.y, cx, cy, insetPx);

    return { x1: i1.x, y1: i1.y, x2: i2.x, y2: i2.y };
}

function insetTowardCenter(x, y, cx, cy, insetPx) {
    const vx = cx - x;
    const vy = cy - y;
    const len = Math.sqrt(vx * vx + vy * vy) || 1;
    const ux = vx / len;
    const uy = vy / len;

    return {
        x: x + ux * insetPx,
        y: y + uy * insetPx
    };
}

function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
}



function clampPointToCanvas(x, y, w, h, inset) {
    return {
        x: Math.max(inset, Math.min(w - inset, x)),
        y: Math.max(inset, Math.min(h - inset, y))
    };
}


// ==========================================================
// 🌀 Hit test: verifica se o toque pegou um handle
// Se pegou, retorna qual handle
// ==========================================================
function getObliqueHandleHit(element, clientX, clientY) {
    const enabled = cornerstone.getEnabledElement(element);
    if (!enabled || !enabled.canvas) return null;

    const canvas = enabled.canvas;
    const rect = canvas.getBoundingClientRect();

    // coords canvas reais
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);

    // centro atual em canvas (já calculado pela sua projeção)
    const center = getCurrentCrosshairCenterCanvas(element);
    if (!center) return null;

    const xCanvas = center.xCanvas;
    const yCanvas = center.yCanvas;

    const w = canvas.width;
    const h = canvas.height;

    const angle = getObliqueAngleForViewport(element.id);

    const handleRadiusForHit = 18;
    const visualHandleRadius = 7;
    const inset = visualHandleRadius + 10;
    const maxLen = Math.max(w, h) * 2;

    const ux = Math.cos(angle),
        uy = Math.sin(angle);
    const vx = Math.cos(angle + Math.PI / 2),
        vy = Math.sin(angle + Math.PI / 2);

    const p1 = clampPointToCanvas(xCanvas - ux * maxLen, yCanvas - uy * maxLen, w, h, inset);
    const p2 = clampPointToCanvas(xCanvas + ux * maxLen, yCanvas + uy * maxLen, w, h, inset);

    const q1 = clampPointToCanvas(xCanvas - vx * maxLen, yCanvas - vy * maxLen, w, h, inset);
    const q2 = clampPointToCanvas(xCanvas + vx * maxLen, yCanvas + vy * maxLen, w, h, inset);

    const handles = [
        { type: 'mainA', x: p1.x, y: p1.y },
        { type: 'mainB', x: p2.x, y: p2.y },
        { type: 'perpA', x: q1.x, y: q1.y },
        { type: 'perpB', x: q2.x, y: q2.y }
    ];

    for (let i = 0; i < handles.length; i++) {
        const dx = x - handles[i].x;
        const dy = y - handles[i].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= handleRadiusForHit) {
            return {
                handleType: handles[i].type,
                centerX: xCanvas,
                centerY: yCanvas,
                touchX: x,
                touchY: y
            };
        }
    }

    return null;
}


// ==========================================================
// 🌀 Centro atual em canvas (mesma projeção usada pela mira)
// ==========================================================
function getCurrentCrosshairCenterCanvas(element) {
    if (!volumeData) return null;

    var xCanvas, yCanvas;

    if (element.id === 'endo-axial') {
        var coordsAxial = cornerstone.pixelToCanvas(element, { x: crosshairState.x, y: crosshairState.y });
        xCanvas = coordsAxial.x;
        yCanvas = coordsAxial.y;
    } else if (element.id === 'endo-coronal') {
        var zInvertedCoronal = (volumeMeta.z - 1) - crosshairState.z;
        var coordsCoronal = cornerstone.pixelToCanvas(element, { x: crosshairState.x, y: zInvertedCoronal });
        xCanvas = coordsCoronal.x;
        yCanvas = coordsCoronal.y;
    } else if (element.id === 'endo-sagittal') {
        var zInvertedSagittal = (volumeMeta.z - 1) - crosshairState.z;
        var coordsSagittal = cornerstone.pixelToCanvas(element, { x: crosshairState.y, y: zInvertedSagittal });
        xCanvas = coordsSagittal.x;
        yCanvas = coordsSagittal.y;
    } else {
        return null;
    }

    return { xCanvas: xCanvas, yCanvas: yCanvas };
}

// ==========================================================
// 🌀 Handlers CAPTURE: intercepta SÓ quando tocar no handle.
// Se não tocar no handle, deixa o evento passar para a mira normal.
// ==========================================================
function onObliqueTouchStartCapture(event) {
    if (!window.isObliqueModeActive || !isCrosshairActive) return;
    const element = event.currentTarget;
    if (!element) return;

    if (!event.touches || event.touches.length !== 1) return;

    const touch = event.touches[0];
    const hit = getObliqueHandleHit(element, touch.clientX, touch.clientY);

    if (!hit) return; // não tocou na bolinha => deixa a mira normal agir

    if (event.cancelable) event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    if (event.stopPropagation) event.stopPropagation();

    beginObliqueRotation(element, hit.touchX, hit.touchY);
}

function onObliqueTouchMoveCapture(event) {
    if (!window.isObliqueModeActive || !obliqueDragState.active) return;

    const element = event.currentTarget;
    if (!element) return;
    if (!event.touches || event.touches.length !== 1) return;

    const touch = event.touches[0];

    if (event.cancelable) event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    if (event.stopPropagation) event.stopPropagation();

    continueObliqueRotation(element, touch.clientX, touch.clientY);
}

function onObliqueTouchEndCapture(event) {
    if (!window.isObliqueModeActive || !obliqueDragState.active) return;

    if (event.cancelable) event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    if (event.stopPropagation) event.stopPropagation();

    endObliqueRotation();
}


// Mouse (desktop teste)
function onObliqueMouseDownCapture(event) {
    if (!isObliqueModeActive || !isCrosshairActive) return;
    var element = event.currentTarget;
    if (!element) return;

    var hit = getObliqueHandleHit(element, event.pageX, event.pageY);
    if (!hit) return;

    if (event.cancelable) event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    if (event.stopPropagation) event.stopPropagation();

    beginObliqueRotation(element, hit.touchX, hit.touchY);
}

function onObliqueMouseMoveCapture(event) {
    if (!isObliqueModeActive) return;
    if (!obliqueDragState.active) return;

    if (event.cancelable) event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    if (event.stopPropagation) event.stopPropagation();

    continueObliqueRotation(event.currentTarget, event.pageX, event.pageY);
}

function onObliqueMouseUpCapture(event) {
    if (!isObliqueModeActive) return;
    if (!obliqueDragState.active) return;

    if (event.cancelable) event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    if (event.stopPropagation) event.stopPropagation();

    endObliqueRotation();
}

// ==========================================================
// 🌀 Início/continuação/fim da rotação
// ==========================================================
function beginObliqueRotation(element, touchXCanvas, touchYCanvas) {
    obliqueDragState.active = true;
    obliqueDragState.elementId = element.id;

    const center = getCurrentCrosshairCenterCanvas(element);
    if (!center) return;

    obliqueDragState.startAngle = Math.atan2((touchYCanvas - center.yCanvas), (touchXCanvas - center.xCanvas));

    // guarda orientação global (sincronizada)
    obliqueDragState.startYaw = obliqueOrientation.yaw;
    obliqueDragState.startPitch = obliqueOrientation.pitch;
    obliqueDragState.startRoll = obliqueOrientation.roll;

    // liga “preview mode” apenas durante drag
    window.__obliqueIsDragging = true;

    renderAllObliquePreview();
    forceUpdateAllEndoViewports();
}


function continueObliqueRotation(element, clientX, clientY) {
    if (!obliqueDragState.active) return;

    // Throttle para performance (30fps)
    const now = Date.now();
    if (now - obliqueLastRenderTime < obliqueMinFrameIntervalMs) return;
    obliqueLastRenderTime = now;

    // [INICIO DA ATUALIZAÇÃO DO ESTADO] 
    const enabled = cornerstone.getEnabledElement(element);
    const canvas = enabled.canvas;
    const rect = canvas.getBoundingClientRect();
    const touchXCanvas = (clientX - rect.left) * (canvas.width / rect.width);
    const touchYCanvas = (clientY - rect.top) * (canvas.height / rect.height);
    const center = getCurrentCrosshairCenterCanvas(element);

    if (center) {
        const currentAngle = Math.atan2((touchYCanvas - center.yCanvas), (touchXCanvas - center.xCanvas));
        const deltaAngle = normalizeAngleRadians(currentAngle - obliqueDragState.startAngle);

        if (obliqueDragState.elementId === 'endo-axial') {
            obliqueOrientation.yaw = obliqueDragState.startYaw + deltaAngle;
        } else if (obliqueDragState.elementId === 'endo-coronal') {
            obliqueOrientation.roll = obliqueDragState.startRoll + deltaAngle;
        } else if (obliqueDragState.elementId === 'endo-sagittal') {
            obliqueOrientation.pitch = obliqueDragState.startPitch + deltaAngle;
        }

        // Sincroniza estado global
        obliqueState.rotZ = obliqueOrientation.yaw;
        obliqueState.rotY = obliqueOrientation.roll;
        obliqueState.rotX = obliqueOrientation.pitch;
    }
    // [FIM DA ATUALIZAÇÃO]

    // ✅ Renderiza PREVIEW (Baixa resolução para ser rápido)
    renderAllObliquePreview();

    // Atualiza as linhas coloridas
    forceUpdateAllEndoViewports();
}



function endObliqueRotation() {
    obliqueDragState.active = false;
    window.__obliqueIsDragging = false; // Flag crucial para o render

    // 1. Redesenha overlays imediatamente para remover estados visuais de arraste
    forceUpdateAllEndoViewports();

    // 2. DISPARA RENDERIZAÇÃO EM ALTA RESOLUÇÃO (HD)
    requestAnimationFrame(() => {
        renderAllObliqueHighQuality();
    });
}


// Tap: renderiza em alta quando usuário tocar/clicar na viewport
function onObliqueTapHighQuality(event) {
    if (!isObliqueModeActive) return;
    if (!isCrosshairActive) return;

    // Se estava girando handle, não dispara HQ aqui
    if (obliqueDragState.active) return;

    try {
        renderAllObliqueHighQuality();
    } catch (e) {
        console.warn("Erro ao renderizar oblíquo HQ:", e);
    }
}

// ==========================================================
// 🌀 Render: preview e high quality
// ==========================================================
function renderAllObliquePreview() {
    if (!volumeData) return;
    if (!window.__obliqueIsDragging) return;
    renderObliqueForViewport('endo-axial', 'axial', obliqueState.previewStep);
    renderObliqueForViewport('endo-coronal', 'coronal', obliqueState.previewStep);
    renderObliqueForViewport('endo-sagittal', 'sagittal', obliqueState.previewStep);
}

function renderAllObliqueHighQuality() {
    if (!volumeData) return;

    renderObliqueForViewport('endo-axial', 'axial', obliqueState.highQualityStep);
    renderObliqueForViewport('endo-coronal', 'coronal', obliqueState.highQualityStep);
    renderObliqueForViewport('endo-sagittal', 'sagittal', obliqueState.highQualityStep);
}

// Renderiza uma viewport com reslice oblíquo
function renderObliqueForViewport(elementId, planeName, step) {
    var element = document.getElementById(elementId);
    if (!element) return;

    // Descobre dimensões base do plano
    var width, height;

    if (planeName === 'axial') {
        width = volumeMeta.x;
        height = volumeMeta.y;
    } else if (planeName === 'coronal') {
        width = volumeMeta.x;
        height = volumeMeta.z;
    } else if (planeName === 'sagittal') {
        width = volumeMeta.y;
        height = volumeMeta.z;
    } else {
        return;
    }

    // Gera pixels oblíquos
    var pixelData = generateObliqueSlicePixels(planeName, width, height, step);

    // Cria um objeto de imagem compatível com cornerstone
    var imageObject = createCornerstoneImageFromPixels(
        'oblique:' + planeName + ':' + Date.now(),
        pixelData,
        width,
        height,
        planeName
    );

    // Exibe sem alterar a lógica da mira
    cornerstone.displayImage(element, imageObject);

    // Redesenha para a mira (ela continua sendo desenhada no render event)
    try { cornerstone.updateImage(element); } catch (e) {}
}

// Gera pixels Oblíquos (MODIFICADO)
function generateObliqueSlicePixels(planeName, width, height, step) {
    var data = new Int16Array(width * height);

    // Vetores base originais
    var baseU, baseV;

    if (planeName === 'axial') {
        baseU = { x: 1, y: 0, z: 0 };
        baseV = { x: 0, y: 1, z: 0 };
    } else if (planeName === 'coronal') {
        baseU = { x: 1, y: 0, z: 0 };
        baseV = { x: 0, y: 0, z: 1 };
    } else { // sagittal
        baseU = { x: 0, y: 1, z: 0 };
        baseV = { x: 0, y: 0, z: 1 };
    }

    let imgRotX = obliqueState.rotX;
    let imgRotY = obliqueState.rotY;
    let imgRotZ = obliqueState.rotZ;

    if (planeName === 'axial') {
        imgRotZ = 0; // Axial não gira "roda de carro"
    } else if (planeName === 'coronal') {
        imgRotY = 0; // Coronal não gira lateralmente
    } else if (planeName === 'sagittal') {
        imgRotX = 0; // Sagittal não tomba para frente/trás visualmente
    }

    // Aplica rotação ESTABILIZADA aos vetores
    var rotatedU = applyEulerRotation(baseU, imgRotX, imgRotY, imgRotZ);
    var rotatedV = applyEulerRotation(baseV, imgRotX, imgRotY, imgRotZ);

    // Centro do corte (Crosshair)
    var center = { x: crosshairState.x, y: crosshairState.y, z: crosshairState.z };

    // Helper getVoxel (Mantido)
    function getVoxel(x, y, z) {
        var xi = Math.round(x);
        var yi = Math.round(y);
        var zi = Math.round(z);

        if (xi < 0 || xi >= volumeMeta.x) return -1000;
        if (yi < 0 || yi >= volumeMeta.y) return -1000;
        if (zi < 0 || zi >= volumeMeta.z) return -1000;

        return volumeData[zi * volumeMeta.x * volumeMeta.y + yi * volumeMeta.x + xi];
    }

    // Loop de renderização
    var halfW = (width - 1) / 2;
    var halfH = (height - 1) / 2;

    for (var j = 0; j < height; j += step) { // Otimização simples no loop Y também
        for (var i = 0; i < width; i += step) {

            // Offset centrado
            var du = (i - halfW);
            var dv = (j - halfH);

            // Ponto 3D
            var x = center.x + du * rotatedU.x + dv * rotatedV.x;
            var y = center.y + du * rotatedU.y + dv * rotatedV.y;
            var z = center.z + du * rotatedU.z + dv * rotatedV.z;

            // Espelhamento visual Z para coronal/sagittal (padrão médico)
            if (planeName === 'coronal' || planeName === 'sagittal') {
                z = (volumeMeta.z - 1) - z;
            }

            // Preenchimento (com suporte a step para preview)
            var val = getVoxel(x, y, z);

            // Se for preview (step > 1), preenche o bloco
            if (step > 1) {
                for (let dy = 0; dy < step; dy++) {
                    for (let dx = 0; dx < step; dx++) {
                        if (j + dy < height && i + dx < width) {
                            data[(j + dy) * width + (i + dx)] = val;
                        }
                    }
                }
            } else {
                data[j * width + i] = val;
            }
        }
    }

    return data;
}

function forceUpdateAllEndoViewports() {
    const ids = ['endo-axial', 'endo-coronal', 'endo-sagittal'];
    ids.forEach(function(id) {
        var el = document.getElementById(id);
        if (!el) return;
        try { cornerstone.updateImage(el); } catch (e) {}
    });
}


// Cria image object para cornerstone
function createCornerstoneImageFromPixels(imageId, pixelData, width, height, planeName) {
    var rowPixelSpacing = (planeName === 'axial') ? volumeMeta.pixelSpacing : volumeMeta.sliceThickness;
    var columnPixelSpacing = volumeMeta.pixelSpacing;

    return {
        imageId: imageId,
        minPixelValue: volumeMeta.min,
        maxPixelValue: volumeMeta.max,
        slope: 1.0,
        intercept: 0,
        windowCenter: safeState.wc,
        windowWidth: safeState.ww,
        rows: height,
        columns: width,
        height: height,
        width: width,
        color: false,
        columnPixelSpacing: columnPixelSpacing,
        rowPixelSpacing: rowPixelSpacing,
        invert: false,
        sizeInBytes: width * height * 2,
        getPixelData: function() { return pixelData; }
    };
}

// Matemática: rotação Euler aplicada a um vetor
function applyEulerRotation(vec, rotX, rotY, rotZ) {
    // Rx
    var cx = Math.cos(rotX),
        sx = Math.sin(rotX);
    var x1 = vec.x;
    var y1 = vec.y * cx - vec.z * sx;
    var z1 = vec.y * sx + vec.z * cx;

    // Ry
    var cy = Math.cos(rotY),
        sy = Math.sin(rotY);
    var x2 = x1 * cy + z1 * sy;
    var y2 = y1;
    var z2 = -x1 * sy + z1 * cy;

    // Rz
    var cz = Math.cos(rotZ),
        sz = Math.sin(rotZ);
    var x3 = x2 * cz - y2 * sz;
    var y3 = x2 * sz + y2 * cz;
    var z3 = z2;

    return { x: x3, y: y3, z: z3 };
}

// Normaliza ângulo para [-PI, PI]
function normalizeAngleRadians(angle) {
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
}

// ==========================================================
// 🚀 INICIALIZAÇÃO NO DOM (GARANTIA DE FUNCIONAMENTO)
// ==========================================================
document.addEventListener('touchstart', resetTimer);
window.onload = () => {
    const active = document.querySelector('.dock-item.active');
    if (active) movePill(active);

    // GARANTE: ao abrir na AXIAL, dock aparece sempre
    setDockVisibility(true);
    window.__dockShownInEndoByHotspot = false;

    resetTimer();
};