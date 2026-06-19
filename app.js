document.addEventListener('DOMContentLoaded', () => {
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const previewList = document.getElementById('previewList');
  const downloadZipBtn = document.getElementById('downloadZipBtn');
  const fileCountSpan = document.getElementById('fileCount');

  // Settings
  const presetButtons = document.querySelectorAll('.btn-preset');
  const customSettings = document.getElementById('customSettings');
  const qualitySlider = document.getElementById('qualitySlider');
  const qualityValue = document.getElementById('qualityValue');
  const maxWidthInput = document.getElementById('maxWidthInput');
  const maxHeightInput = document.getElementById('maxHeightInput');

  let currentFiles = [];
  let compressedFiles = [];

  const PRESETS = {
    mail: { quality: 50, maxWidth: 800, maxHeight: 800 },
    sns: { quality: 75, maxWidth: 1200, maxHeight: 1200 },
    high: { quality: 90, maxWidth: 2048, maxHeight: 2048 }
  };

  let currentSettings = { ...PRESETS.mail }; // Default is mail
  let isCustom = false;

  // Setup Presets
  presetButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      presetButtons.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      const preset = e.target.dataset.preset;

      if (preset === 'custom') {
        isCustom = true;
        customSettings.classList.remove('disabled');
        qualitySlider.disabled = false;
        maxWidthInput.disabled = false;
        maxHeightInput.disabled = false;
        updateCustomSettingsFromInputs();
      } else {
        isCustom = false;
        customSettings.classList.add('disabled');
        qualitySlider.disabled = true;
        maxWidthInput.disabled = true;
        maxHeightInput.disabled = true;
        currentSettings = { ...PRESETS[preset] };
        updateInputsFromSettings();
        recompressAll();
      }
    });
  });

  qualitySlider.addEventListener('input', (e) => {
    qualityValue.textContent = e.target.value;
    updateCustomSettingsFromInputs();
  });
  
  qualitySlider.addEventListener('change', recompressAll);
  maxWidthInput.addEventListener('change', () => { updateCustomSettingsFromInputs(); recompressAll(); });
  maxHeightInput.addEventListener('change', () => { updateCustomSettingsFromInputs(); recompressAll(); });

  function updateInputsFromSettings() {
    qualitySlider.value = currentSettings.quality;
    qualityValue.textContent = currentSettings.quality;
    maxWidthInput.value = currentSettings.maxWidth;
    maxHeightInput.value = currentSettings.maxHeight;
  }

  function updateCustomSettingsFromInputs() {
    if (!isCustom) return;
    currentSettings = {
      quality: parseInt(qualitySlider.value, 10),
      maxWidth: parseInt(maxWidthInput.value, 10) || 1920,
      maxHeight: parseInt(maxHeightInput.value, 10) || 1920
    };
  }

  updateInputsFromSettings(); // Init

  // Drag & Drop Handlers
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });

  fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    fileInput.value = ''; // Reset
  });

  function handleFiles(files) {
    const validFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (validFiles.length === 0) return;

    if (currentFiles.length === 0) {
      previewList.innerHTML = ''; // clear empty state
    }

    validFiles.forEach(file => {
      // Add to list and process
      const id = Date.now() + Math.random().toString(36).substring(2);
      currentFiles.push({ id, file });
      createPreviewElement(id, file);
      compressImage(id, file);
    });
  }

  function createPreviewElement(id, file) {
    const div = document.createElement('div');
    div.className = 'preview-item';
    div.id = `preview-${id}`;
    
    const sizeKB = (file.size / 1024).toFixed(1);
    
    div.innerHTML = `
      <img src="${URL.createObjectURL(file)}" class="preview-thumb" alt="preview">
      <div class="preview-info">
        <div class="preview-name">${file.name}</div>
        <div class="preview-stats">
          <span class="stat-original">${sizeKB} KB</span>
          <span class="stat-compressed" id="compressed-size-${id}">処理中...</span>
          <span class="stat-ratio" id="ratio-${id}">-</span>
        </div>
      </div>
      <button class="btn-download-single" id="btn-dl-${id}" disabled>個別ダウンロード</button>
    `;
    
    previewList.appendChild(div);
  }

  async function compressImage(id, file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          const maxW = currentSettings.maxWidth;
          const maxH = currentSettings.maxHeight;

          // Resize logic
          if (width > height) {
            if (width > maxW) {
              height = Math.round((height *= maxW / width));
              width = maxW;
            }
          } else {
            if (height > maxH) {
              width = Math.round((width *= maxH / height));
              height = maxH;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          
          // Background for transparent images (e.g., PNGs converted to JPEG)
          if (file.type === 'image/png' || file.type === 'image/webp') {
             ctx.fillStyle = '#fff';
             ctx.fillRect(0, 0, width, height);
          }
          
          ctx.drawImage(img, 0, 0, width, height);
          
          // Ensure format
          let mimeType = file.type;
          if (mimeType !== 'image/webp' && mimeType !== 'image/png') {
             mimeType = 'image/jpeg';
          }

          const quality = currentSettings.quality / 100;
          
          canvas.toBlob((blob) => {
            const ext = mimeType.split('/')[1];
            const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + `_compressed.${ext}`, {
              type: mimeType
            });
            
            updatePreviewElement(id, file, newFile);
            
            // update compressed files list
            const existingIndex = compressedFiles.findIndex(cf => cf.id === id);
            if (existingIndex > -1) {
              compressedFiles[existingIndex].file = newFile;
            } else {
              compressedFiles.push({ id, file: newFile });
            }
            
            updateGlobalUI();
            resolve();
          }, mimeType, quality);
        };
      };
    });
  }

  function updatePreviewElement(id, originalFile, compressedFile) {
    const sizeOriginal = originalFile.size;
    const sizeCompressed = compressedFile.size;
    
    const sizeCompKB = (sizeCompressed / 1024).toFixed(1);
    let ratio = Math.round((sizeCompressed / sizeOriginal) * 100);
    if (ratio > 100) ratio = 100; // sometimes compressed is larger if quality is high and original is highly compressed
    
    document.getElementById(`compressed-size-${id}`).textContent = `${sizeCompKB} KB`;
    document.getElementById(`ratio-${id}`).textContent = sizeCompressed < sizeOriginal ? `-${100 - ratio}%` : `+${ratio - 100}%`;
    
    const dlBtn = document.getElementById(`btn-dl-${id}`);
    dlBtn.disabled = false;
    dlBtn.onclick = () => {
      const url = URL.createObjectURL(compressedFile);
      const a = document.createElement('a');
      a.href = url;
      a.download = compressedFile.name;
      a.click();
      URL.revokeObjectURL(url);
    };
  }

  async function recompressAll() {
    if (currentFiles.length === 0) return;
    
    currentFiles.forEach(item => {
      document.getElementById(`compressed-size-${item.id}`).textContent = '再処理中...';
      document.getElementById(`ratio-${item.id}`).textContent = '-';
      document.getElementById(`btn-dl-${item.id}`).disabled = true;
    });

    for (const item of currentFiles) {
      await compressImage(item.id, item.file);
    }
  }

  function updateGlobalUI() {
    fileCountSpan.textContent = `(${compressedFiles.length}件)`;
    downloadZipBtn.disabled = compressedFiles.length === 0;
  }

  // ZIP Download
  downloadZipBtn.addEventListener('click', () => {
    if (compressedFiles.length === 0) return;
    
    downloadZipBtn.textContent = 'ZIP生成中...';
    downloadZipBtn.disabled = true;

    const zip = new JSZip();
    compressedFiles.forEach(item => {
      zip.file(item.file.name, item.file);
    });

    zip.generateAsync({ type: "blob" })
    .then(function(content) {
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = "compressed_images.zip";
      a.click();
      URL.revokeObjectURL(url);
      
      downloadZipBtn.textContent = 'ZIPで一括ダウンロード';
      downloadZipBtn.disabled = false;
    });
  });
});
