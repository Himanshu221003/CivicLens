document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['citizen', 'admin']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'submit-complaint', 'Report a Civic Issue');

  const form = document.getElementById('complaintForm');
  const alertBox = document.getElementById('formAlert');
  const submitBtn = document.getElementById('submitComplaintBtn');
  const categorySelect = document.getElementById('category');
  const latInput = document.getElementById('lat');
  const lngInput = document.getElementById('lng');
  const addressInput = document.getElementById('address');
  const imageInput = document.getElementById('images');
  const previewGrid = document.getElementById('imagePreviewGrid');
  const dupBox = document.getElementById('duplicateWarningBox');
  const dupList = document.getElementById('duplicateList');

  let selectedFiles = [];
  let dupTimer = null;

  // Load Categories
  try {
    const res = await window.CivicAPI.get('/categories');
    (res.categories || []).forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.name;
      opt.textContent = `${cat.name} (${cat.department})`;
      categorySelect.appendChild(opt);
    });
    const urlCat = new URLSearchParams(window.location.search).get('category');
    if (urlCat) categorySelect.value = urlCat;
  } catch {
    window.CivicUI.showToast('Unable to load categories.', 'error');
  }

  // Initialize Leaflet Picker Map
  const defaultCoords = [40.755, -73.984];
  const map = L.map('pickerMap').setView(defaultCoords, 13);
  window.CivicUI.addMapTileLayer(map);

  const marker = L.marker(defaultCoords, { draggable: true }).addTo(map);

  const reverseGeocode = async (lat, lng) => {
    try {
      const data = await window.CivicAPI.get(
        `/location/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
      );
      if (data?.displayName && !addressInput.dataset.manualEdit) {
        addressInput.value = data.displayName.split(',').slice(0, 4).join(',').trim();
      }
    } catch {
      if (!addressInput.value.trim()) {
        addressInput.value = `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
      }
    }
  };

  const setCoordinates = (lat, lng, shouldReverse = true) => {
    const fixedLat = Number(lat.toFixed(6));
    const fixedLng = Number(lng.toFixed(6));
    latInput.value = fixedLat;
    lngInput.value = fixedLng;
    marker.setLatLng([fixedLat, fixedLng]);
    document.getElementById('mapCoordHint').textContent = `Selected: ${fixedLat}, ${fixedLng}`;
    if (shouldReverse) reverseGeocode(fixedLat, fixedLng);
    scheduleDuplicateCheck();
  };

  setCoordinates(defaultCoords[0], defaultCoords[1], false);

  addressInput.addEventListener('input', () => {
    addressInput.dataset.manualEdit = addressInput.value.trim() ? 'true' : '';
  });

  const syncFromLatLngInputs = () => {
    const lat = parseFloat(latInput.value);
    const lng = parseFloat(lngInput.value);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      map.setView([lat, lng], 15);
      setCoordinates(lat, lng, true);
    }
  };
  latInput.addEventListener('change', syncFromLatLngInputs);
  lngInput.addEventListener('change', syncFromLatLngInputs);

  map.on('click', (e) => {
    addressInput.dataset.manualEdit = '';
    setCoordinates(e.latlng.lat, e.latlng.lng, true);
  });

  marker.on('dragend', () => {
    addressInput.dataset.manualEdit = '';
    const pos = marker.getLatLng();
    setCoordinates(pos.lat, pos.lng, true);
  });

  const mapStatusBanner = document.getElementById('mapStatusBanner');
  const setMapBanner = (msg, variant = 'info') => {
    if (!mapStatusBanner) return;
    if (!msg) {
      mapStatusBanner.classList.add('d-none');
      return;
    }
    mapStatusBanner.className = `alert alert-${variant} py-2 px-3 small mb-2`;
    mapStatusBanner.textContent = msg;
  };

  const useIpFallbackLocation = async (reasonMsg) => {
    try {
      const res = await window.CivicAPI.get('/location/ip-locate');
      const loc = res.location;
      if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
        addressInput.dataset.manualEdit = '';
        map.setView([loc.lat, loc.lng], 13);
        setCoordinates(loc.lat, loc.lng, false);
        if (loc.displayName) addressInput.value = loc.displayName;
        const msg = `${reasonMsg} Centered on your approximate area (${loc.displayName || 'detected city'}). Click the map to refine the exact spot.`;
        setMapBanner(msg, 'warning');
        window.CivicUI.showToast(msg, 'warning', 'Approximate Location Used');
        return true;
      }
    } catch {
      // ignore fallback failure
    }
    return false;
  };

  const gpsBtn = document.getElementById('useMyLocationBtn');
  gpsBtn.addEventListener('click', () => {
    setMapBanner('Requesting current location...', 'info');
    if (!navigator.geolocation) {
      useIpFallbackLocation('Browser geolocation is unavailable.');
      return;
    }
    window.CivicUI.setButtonLoading(gpsBtn, true, 'Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        window.CivicUI.setButtonLoading(gpsBtn, false);
        const { latitude, longitude } = pos.coords;
        addressInput.dataset.manualEdit = '';
        map.setView([latitude, longitude], 16);
        setCoordinates(latitude, longitude, true);
        setMapBanner(`GPS locked at ${latitude.toFixed(5)}, ${longitude.toFixed(5)}.`, 'success');
        window.CivicUI.showToast('GPS location locked!', 'success');
      },
      async (err) => {
        window.CivicUI.setButtonLoading(gpsBtn, false);
        const reason =
          err.code === 1
            ? 'Browser blocked GPS permission (click the lock/tune icon in the address bar → Location → Allow).'
            : 'Exact GPS signal unavailable.';
        const fellBack = await useIpFallbackLocation(reason);
        if (!fellBack) {
          setMapBanner(`${reason} You can search for a place or click the map directly.`, 'warning');
          window.CivicUI.showToast(`${reason} Search or click the map directly.`, 'warning');
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  });

  const searchInput = document.getElementById('mapSearchInput');
  const searchBtn = document.getElementById('mapSearchBtn');
  const searchResultsEl = document.getElementById('mapSearchResults');

  const selectSearchResult = (item) => {
    addressInput.dataset.manualEdit = '';
    map.setView([item.lat, item.lng], 16);
    setCoordinates(item.lat, item.lng, false);
    addressInput.value = item.displayName.split(',').slice(0, 4).join(',').trim();
    searchResultsEl.classList.add('d-none');
    setMapBanner(`Pinned: ${addressInput.value}`, 'success');
  };

  const runPlaceSearch = async () => {
    const q = searchInput.value.trim();
    if (q.length < 2) {
      setMapBanner('Enter at least 2 characters to search a city, street, or landmark.', 'warning');
      return;
    }

    setMapBanner(`Searching for "${q}"...`, 'info');
    window.CivicUI.setButtonLoading(searchBtn, true, '...');
    try {
      const res = await window.CivicAPI.get(`/location/search?q=${encodeURIComponent(q)}`);
      const results = res.results || [];
      if (!results.length) {
        searchResultsEl.classList.add('d-none');
        setMapBanner(`No matching place found for "${q}". Try a nearby city or landmark.`, 'warning');
        return;
      }

      selectSearchResult(results[0]);
      if (results.length > 1) {
        searchResultsEl.innerHTML = results
          .map(
            (r, idx) => `
            <button type="button" class="list-group-item list-group-item-action py-2" data-idx="${idx}">
              <i class="fa-solid fa-location-dot text-primary me-1"></i>${window.CivicUI.escapeHtml(r.displayName)}
            </button>
          `
          )
          .join('');
        searchResultsEl.classList.remove('d-none');
        searchResultsEl.querySelectorAll('button').forEach((btn) => {
          btn.addEventListener('click', () => selectSearchResult(results[Number(btn.dataset.idx)]));
        });
      }
    } catch (err) {
      setMapBanner(err.message || 'Location search unavailable right now.', 'danger');
    } finally {
      window.CivicUI.setButtonLoading(searchBtn, false);
    }
  };

  searchBtn.addEventListener('click', runPlaceSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runPlaceSearch();
    }
  });

  // Image Validation & Preview
  const renderPreviews = () => {
    previewGrid.innerHTML = '';
    selectedFiles.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const div = document.createElement('div');
        div.className = 'cl-thumb';
        div.innerHTML = `
          <img src="${ev.target.result}" alt="Preview">
          <button type="button" class="btn btn-danger btn-sm position-absolute top-0 end-0 m-1 py-0 px-1" data-idx="${idx}">
            <i class="fa-solid fa-xmark"></i>
          </button>
        `;
        div.querySelector('button').addEventListener('click', (e) => {
          e.stopPropagation();
          selectedFiles.splice(idx, 1);
          renderPreviews();
        });
        previewGrid.appendChild(div);
      };
      reader.readAsDataURL(file);
    });
  };

  imageInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
        window.CivicUI.showToast(`"${f.name}" is not a supported JPG/PNG/WebP image.`, 'error');
        continue;
      }
      if (f.size > 5 * 1024 * 1024) {
        window.CivicUI.showToast(`"${f.name}" exceeds the 5 MB limit.`, 'error');
        continue;
      }
      if (selectedFiles.length >= 5) {
        window.CivicUI.showToast('Maximum 5 images allowed.', 'warning');
        break;
      }
      selectedFiles.push(f);
    }
    imageInput.value = '';
    renderPreviews();
  });

  // Duplicate Detection (hoisted function declaration avoids TDZ when setCoordinates runs early)
  async function checkDuplicates() {
    const category = categorySelect.value;
    const title = document.getElementById('title').value.trim();
    const description = document.getElementById('description').value.trim();
    const lat = latInput.value;
    const lng = lngInput.value;

    if (!category || !lat || !lng) return;

    try {
      const res = await window.CivicAPI.post('/complaints/check-duplicate', {
        title,
        description,
        category,
        lat,
        lng
      });

      const dups = res.duplicates || [];
      if (!dups.length) {
        dupBox.classList.add('d-none');
        dupList.innerHTML = '';
        return;
      }

      dupBox.classList.remove('d-none');
      dupList.innerHTML = dups
        .map(
          (d) => `
          <div class="bg-white rounded-3 p-2 border d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
            <div>
              <div class="small fw-bold text-primary">${window.CivicUI.escapeHtml(d.complaintId)} (${d.similarityPercent}% match • ${d.distanceMeters}m away)</div>
              <div class="small fw-semibold text-dark">${window.CivicUI.escapeHtml(d.title)}</div>
              <div class="text-muted" style="font-size:0.75rem;">Status: ${window.CivicUI.escapeHtml(d.status)} &bull; ${d.supportCount} supporter(s)</div>
            </div>
            <div class="d-flex gap-2 flex-shrink-0">
              <a href="/complaint-details.html?id=${encodeURIComponent(d.complaintId)}" target="_blank" class="btn btn-sm btn-outline-primary">View</a>
              <button type="button" class="btn btn-sm btn-primary support-dup-btn" data-id="${d._id}">
                <i class="fa-solid fa-thumbs-up me-1"></i>Support
              </button>
            </div>
          </div>
        `
        )
        .join('');

      dupList.querySelectorAll('.support-dup-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const resp = await window.CivicAPI.post(`/complaints/${btn.dataset.id}/support`, {});
            window.CivicUI.showToast(resp.message, 'success');
            btn.disabled = true;
            btn.textContent = 'Supported ✓';
          } catch (err) {
            window.CivicUI.showToast(err.message, 'warning');
          }
        });
      });
    } catch {
      // silent duplicate check failure
    }
  }

  function scheduleDuplicateCheck() {
    clearTimeout(dupTimer);
    dupTimer = setTimeout(checkDuplicates, 500);
  }

  categorySelect.addEventListener('change', scheduleDuplicateCheck);
  document.getElementById('title').addEventListener('input', scheduleDuplicateCheck);
  document.getElementById('checkDupBtn').addEventListener('click', checkDuplicates);

  // Submit Form
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('d-none');

    const title = document.getElementById('title').value.trim();
    const category = categorySelect.value;
    const priority = document.getElementById('priority').value;
    const description = document.getElementById('description').value.trim();
    const address = addressInput.value.trim();
    const landmark = document.getElementById('landmark').value.trim();
    const ward = document.getElementById('ward').value.trim();
    const lat = latInput.value;
    const lng = lngInput.value;

    if (title.length < 5) {
      alertBox.className = 'alert alert-danger small';
      alertBox.textContent = 'Title must be at least 5 characters long.';
      alertBox.classList.remove('d-none');
      return;
    }
    if (!category) {
      alertBox.className = 'alert alert-danger small';
      alertBox.textContent = 'Please select a complaint category.';
      alertBox.classList.remove('d-none');
      return;
    }
    if (description.length < 10) {
      alertBox.className = 'alert alert-danger small';
      alertBox.textContent = 'Please provide a description of at least 10 characters.';
      alertBox.classList.remove('d-none');
      return;
    }
    if (!address || !lat || !lng) {
      alertBox.className = 'alert alert-danger small';
      alertBox.textContent = 'Please select a location on the map and provide an address.';
      alertBox.classList.remove('d-none');
      return;
    }

    const fd = new FormData();
    fd.append('title', title);
    fd.append('category', category);
    fd.append('priority', priority);
    fd.append('description', description);
    fd.append('address', address);
    fd.append('landmark', landmark);
    fd.append('ward', ward);
    fd.append('lat', lat);
    fd.append('lng', lng);
    selectedFiles.forEach((f) => fd.append('images', f));

    window.CivicUI.setButtonLoading(submitBtn, true, 'Submitting...');
    try {
      const res = await window.CivicAPI.post('/complaints', fd);
      const code = res.complaint.complaintId;

      form.classList.add('d-none');
      dupBox.classList.add('d-none');
      document.getElementById('generatedComplaintId').textContent = code;
      document.getElementById('successTrackLink').href = `/track-complaint.html?id=${encodeURIComponent(code)}`;
      document.getElementById('successDetailsLink').href = `/complaint-details.html?id=${encodeURIComponent(code)}`;
      document.getElementById('submissionSuccessBox').classList.remove('d-none');
      window.CivicUI.showToast(`Complaint ${code} submitted!`, 'success');
    } catch (err) {
      alertBox.className = 'alert alert-danger small';
      alertBox.textContent = err.message || 'Failed to submit complaint.';
      alertBox.classList.remove('d-none');
    } finally {
      window.CivicUI.setButtonLoading(submitBtn, false);
    }
  });

  document.getElementById('submitAnotherBtn').addEventListener('click', () => {
    form.reset();
    selectedFiles = [];
    renderPreviews();
    addressInput.dataset.manualEdit = '';
    setCoordinates(defaultCoords[0], defaultCoords[1], false);
    document.getElementById('submissionSuccessBox').classList.add('d-none');
    form.classList.remove('d-none');
  });
});
