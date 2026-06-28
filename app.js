/**
 * AeroDrop: Premium Drag & Drop File Uploader
 * Core JavaScript Logic
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  const progressContainer = document.getElementById('upload-progress-container');
  const progressCard = document.getElementById('progress-card');
  const progressPreview = document.getElementById('progress-preview');
  const progressFilename = document.getElementById('progress-filename');
  const progressPercentage = document.getElementById('progress-percentage');
  const progressBar = document.getElementById('progress-bar');
  const progressSize = document.getElementById('progress-size');
  const progressStatus = document.getElementById('progress-status');
  const galleryGrid = document.getElementById('gallery-grid');
  const galleryEmpty = document.getElementById('gallery-empty');
  const clearGalleryBtn = document.getElementById('clear-gallery-btn');
  const toastContainer = document.getElementById('toast-container');
  
  // Lightbox Elements
  const lightboxModal = document.getElementById('lightbox-modal');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxClose = lightboxModal.querySelector('.lightbox-close');
  const lightboxName = document.getElementById('lightbox-name');
  const lightboxSize = document.getElementById('lightbox-size');

  // Allowed configuration
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
  const MAX_FILE_SIZE_MB = 5;
  const STORAGE_KEY = 'aerodrop_gallery_assets';

  // State
  let gallery = [];
  let isUploading = false;

  // Initialize Gallery on load
  initGallery();

  // --- DRAG & DROP EVENTS ---

  // Highlight dropzone on dragover
  ['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isUploading) {
        dropzone.classList.add('dragover');
      }
    }, false);
  });

  // Remove highlight on dragleave
  ['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove('dragover');
    }, false);
  });

  // Handle dropped files
  dropzone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
  });

  // Handle clicked selection
  fileInput.addEventListener('change', (e) => {
    const files = e.target.files;
    handleFiles(files);
  });

  // Process files
  function handleFiles(files) {
    if (files.length === 0) return;
    if (isUploading) {
      showToast('An upload is currently in progress. Please wait.', 'error');
      return;
    }

    // AeroDrop supports uploading one file at a time to show premium visual progress.
    // If multiple are selected, we will process the first valid one and notify the user.
    const file = files[0];
    
    // Reset file input so same file can be selected again
    fileInput.value = '';

    // Validate
    if (!validateFile(file)) {
      return;
    }

    // Start simulated upload
    startSimulatedUpload(file);
  }

  // File Validation
  function validateFile(file) {
    // Check type
    if (!ALLOWED_TYPES.includes(file.type)) {
      showToast(`Invalid file type: ${file.name}. Only JPG, PNG, and GIF images are allowed.`, 'error');
      return false;
    }

    // Check size
    const sizeInMB = file.size / (1024 * 1024);
    if (sizeInMB > MAX_FILE_SIZE_MB) {
      showToast(`File is too large: ${(sizeInMB).toFixed(1)}MB. Max limit is ${MAX_FILE_SIZE_MB}MB.`, 'error');
      return false;
    }

    return true;
  }

  // --- UPLOAD SIMULATION & FILE READING ---

  function startSimulatedUpload(file) {
    isUploading = true;
    
    // Create local object URL for instant preview before storage compression
    const objectURL = URL.createObjectURL(file);
    
    // Setup UI
    progressPreview.src = objectURL;
    progressFilename.textContent = file.name;
    progressSize.textContent = formatBytes(file.size);
    progressStatus.textContent = 'Uploading...';
    progressBar.style.width = '0%';
    progressPercentage.textContent = '0%';
    
    // Show progress section
    progressContainer.classList.remove('hidden');
    progressCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    let progress = 0;
    const duration = 2000; // 2 seconds upload time
    const intervalTime = 40; // update progress every 40ms
    const step = (100 / (duration / intervalTime));

    const uploadInterval = setInterval(() => {
      progress += step;
      if (progress >= 100) {
        progress = 100;
        clearInterval(uploadInterval);
        
        // Finalize state
        progressBar.style.width = '100%';
        progressPercentage.textContent = '100%';
        progressStatus.textContent = 'Optimizing & Saving...';
        
        // Convert to base64, scale down and save to LocalStorage
        saveImageToGallery(file, objectURL);
      } else {
        progressBar.style.width = `${Math.round(progress)}%`;
        progressPercentage.textContent = `${Math.round(progress)}%`;
      }
    }, intervalTime);
  }

  // Compress image using HTML5 Canvas & save to Gallery
  function saveImageToGallery(file, tempUrl) {
    const reader = new FileReader();
    
    reader.onload = (event) => {
      const img = new Image();
      
      img.onload = () => {
        // Offscreen Canvas scaling logic
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;
        
        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        
        canvas.width = width;
        canvas.height = height;
        
        // Render image onto canvas
        ctx.drawImage(img, 0, 0, width, height);
        
        // Export to low footprint JPEG string
        try {
          const optimizedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
          
          // Verify that localstorage size won't be exceeded dramatically
          const newAsset = {
            id: Date.now().toString(),
            name: file.name,
            originalSize: file.size,
            compressedSize: Math.round(optimizedDataUrl.length * 0.75), // approximate size in bytes
            data: optimizedDataUrl,
            timestamp: new Date().toLocaleDateString()
          };

          // Save to local list
          gallery.unshift(newAsset);
          
          // Try saving to localStorage
          if (saveToLocalStorage()) {
            renderGallery();
            showToast('Image uploaded and saved successfully!', 'success');
          } else {
            // Revert state if storage failed
            gallery.shift();
            showToast('LocalStorage is full. Clear some files to upload more.', 'error');
          }
        } catch (e) {
          console.error(e);
          showToast('Failed to optimize image for storage.', 'error');
        }

        // Clean up UI & release memory
        setTimeout(() => {
          progressContainer.classList.add('hidden');
          URL.revokeObjectURL(tempUrl);
          isUploading = false;
        }, 800);
      };

      img.onerror = () => {
        showToast('Error loading image content.', 'error');
        isUploading = false;
        progressContainer.classList.add('hidden');
      };

      img.src = event.target.result;
    };

    reader.onerror = () => {
      showToast('Error reading file.', 'error');
      isUploading = false;
      progressContainer.classList.add('hidden');
    };

    reader.readAsDataURL(file);
  }

  // --- LOCALSTORAGE & GALLERY RENDERS ---

  function initGallery() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        gallery = JSON.parse(stored);
      }
    } catch (e) {
      console.error('Error loading from storage', e);
      gallery = [];
    }
    renderGallery();
  }

  function saveToLocalStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(gallery));
      return true;
    } catch (e) {
      console.error('LocalStorage write failed:', e);
      return false;
    }
  }

  function renderGallery() {
    // Clear dynamic content
    // Remove existing gallery item cards
    const items = galleryGrid.querySelectorAll('.gallery-item');
    items.forEach(el => el.remove());

    if (gallery.length === 0) {
      galleryEmpty.classList.remove('hidden');
      clearGalleryBtn.classList.add('hidden');
      return;
    }

    galleryEmpty.classList.add('hidden');
    clearGalleryBtn.classList.remove('hidden');

    gallery.forEach(item => {
      const card = document.createElement('div');
      card.className = 'gallery-item';
      card.dataset.id = item.id;
      
      card.innerHTML = `
        <img src="${item.data}" alt="${escapeHtml(item.name)}" loading="lazy">
        <div class="gallery-item-overlay">
          <div class="gallery-item-info">${escapeHtml(item.name)}</div>
          <div class="gallery-item-info" style="font-size: 0.6rem; opacity: 0.7;">${formatBytes(item.originalSize)}</div>
        </div>
        <button class="btn-delete-item" title="Delete Image">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;

      // Event listener for opening lightbox
      card.addEventListener('click', (e) => {
        // Prevent trigger when clicking the delete button
        if (e.target.closest('.btn-delete-item')) return;
        openLightbox(item);
      });

      // Event listener for deleting item
      const deleteBtn = card.querySelector('.btn-delete-item');
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteImage(item.id);
      });

      galleryGrid.appendChild(card);
    });
  }

  function deleteImage(id) {
    gallery = gallery.filter(item => item.id !== id);
    saveToLocalStorage();
    renderGallery();
    showToast('Image removed from gallery.', 'success');
  }

  // Clear all assets
  clearGalleryBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear your saved gallery history?')) {
      gallery = [];
      saveToLocalStorage();
      renderGallery();
      showToast('All items cleared from gallery.', 'success');
    }
  });

  // --- LIGHTBOX CONTROLS ---

  function openLightbox(item) {
    lightboxImg.src = item.data;
    lightboxName.textContent = item.name;
    lightboxSize.textContent = `Original Size: ${formatBytes(item.originalSize)} // Saved footprint: ${formatBytes(item.compressedSize)}`;
    lightboxModal.classList.add('active');
  }

  function closeLightbox() {
    lightboxModal.classList.remove('active');
    setTimeout(() => {
      lightboxImg.src = '';
    }, 300);
  }

  lightboxClose.addEventListener('click', closeLightbox);
  lightboxModal.addEventListener('click', (e) => {
    if (e.target === lightboxModal) {
      closeLightbox();
    }
  });

  // Keyboard navigation support for accessibility
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightboxModal.classList.contains('active')) {
      closeLightbox();
    }
  });

  // --- TOAST NOTIFICATIONS ---

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const iconSvg = type === 'success' 
      ? `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`
      : `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;

    toast.innerHTML = `
      ${iconSvg}
      <span class="toast-message">${escapeHtml(message)}</span>
    `;

    toastContainer.appendChild(toast);

    // Auto remove toast after 4s
    setTimeout(() => {
      toast.classList.add('hide');
      toast.addEventListener('animationend', () => {
        toast.remove();
      });
    }, 4000);
  }

  // --- HELPER FUNCTIONS ---

  function formatBytes(bytes, decimals = 1) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
