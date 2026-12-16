/* MENTORA · cv-models.js — TensorFlow.js-based computer vision models */
/* Loaded dynamically. Provides face detection (BlazeFace) and phone detection (COCO-SSD). */
/* All processing is LOCAL — no images are uploaded. */
(() => {
  'use strict';

  const MODEL_STATE = {
    face: { loaded: false, loading: false, model: null, error: null },
    phone: { loaded: false, loading: false, model: null, error: null },
    landmarks: { loaded: false, loading: false, model: null, error: null }
  };

  /* Temporal smoothing for phone detection */
  let phoneDetectionBuffer = [];
  const PHONE_SMOOTHING_WINDOW = 3;

  /* Performance tracking */
  const perfStats = {
    faceInferenceMs: 0,
    phoneInferenceMs: 0,
    landmarksInferenceMs: 0,
    lastFaceDetection: null,
    lastPhoneDetection: null,
    totalFaceInferences: 0,
    totalPhoneInferences: 0,
    modelLoadTimeMs: { face: 0, phone: 0 }
  };

  /* Load TensorFlow.js and models from CDN */
  let tensorflowLoadPromise = null;
  async function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Failed to load: ${src}`));
      document.head.appendChild(script);
    });
  }

  async function loadTensorFlow() {
    if (tensorflowLoadPromise) return tensorflowLoadPromise;
    tensorflowLoadPromise = (async () => {
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js');
      return true;
    } catch (error) {
      console.warn('MENTORA CV: TensorFlow.js could not be loaded.', error.message);
      return false;
    }
    })();
    return tensorflowLoadPromise;
  }

  /* ── Face Detection (BlazeFace) ── */
  async function loadFaceModel() {
    if (MODEL_STATE.face.loaded || MODEL_STATE.face.loading) return MODEL_STATE.face.loaded;
    MODEL_STATE.face.loading = true;
    try {
      const start = performance.now();
      const tfLoaded = await loadTensorFlow();
      if (!tfLoaded) throw new Error('TensorFlow.js is unavailable');
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/blazeface@0.0.7/dist/blazeface.min.js');
      if (!globalThis.blazeface) throw new Error('BlazeFace model script did not load');
      MODEL_STATE.face.model = await globalThis.blazeface.load({ maxFaces: 10, iouThreshold: 0.3, scoreThreshold: 0.6 });
      MODEL_STATE.face.loaded = true;
      perfStats.modelLoadTimeMs.face = performance.now() - start;
      console.log(`MENTORA CV: BlazeFace loaded in ${perfStats.modelLoadTimeMs.face.toFixed(0)}ms`);
    } catch (error) {
      MODEL_STATE.face.error = error.message;
      console.warn('MENTORA CV: Face model load failed:', error.message);
    }
    MODEL_STATE.face.loading = false;
    return MODEL_STATE.face.loaded;
  }

  async function detectFace(videoElement) {
    if (!MODEL_STATE.face.loaded) {
      const loaded = await loadFaceModel();
      if (!loaded) return { detected: false, confidence: 0, faces: [], error: MODEL_STATE.face.error };
    }
    try {
      const start = performance.now();
      const predictions = await MODEL_STATE.face.model.estimateFaces(videoElement, false);
      perfStats.faceInferenceMs = performance.now() - start;
      perfStats.totalFaceInferences++;
      perfStats.lastFaceDetection = new Date().toISOString();

      if (predictions.length > 0) {
        const face = predictions[0];
        const confidence = face.probability?.[0] ?? 0.85;
        return {
          detected: true,
          confidence,
          faceCount: predictions.length,
          faces: predictions.map(p => ({
            bbox: p.topLeft && p.bottomRight ? {
              x: p.topLeft[0],
              y: p.topLeft[1],
              width: p.bottomRight[0] - p.topLeft[0],
              height: p.bottomRight[1] - p.topLeft[1]
            } : null,
            landmarks: p.landmarks || [],
            confidence: p.probability?.[0] ?? 0.85
          })),
          inferenceMs: perfStats.faceInferenceMs,
          error: null
        };
      }
      return { detected: false, confidence: 0, faceCount: 0, faces: [], inferenceMs: perfStats.faceInferenceMs, error: null };
    } catch (error) {
      return { detected: false, confidence: 0, faceCount: 0, faces: [], error: error.message };
    }
  }

  /* ── Eye/Attention Estimation (from BlazeFace landmarks) ── */
  function estimateAttention(faceResult) {
    if (!faceResult.detected || !faceResult.faces.length) {
      return { attentive: false, confidence: 0, eyesVisible: false, lookingAway: false, headPose: null };
    }
    const face = faceResult.faces[0];
    const landmarks = face.landmarks || [];
    if (landmarks.length < 4) {
      return { attentive: true, confidence: 0.5, eyesVisible: false, lookingAway: false, headPose: null, note: 'Insufficient landmarks for detailed estimation' };
    }

    /* BlazeFace landmarks: 0=rightEye, 1=leftEye, 2=nose, 3=mouth, 4=rightEar, 5=leftEar */
    const rightEye = landmarks[0];
    const leftEye = landmarks[1];
    const nose = landmarks[2];

    /* Basic head pose estimation from landmark positions */
    let lookingAway = false;
    let headPose = 'frontal';
    if (rightEye && leftEye && nose) {
      const eyeCenter = [(rightEye[0] + leftEye[0]) / 2, (rightEye[1] + leftEye[1]) / 2];
      const eyeWidth = Math.abs(rightEye[0] - leftEye[0]);
      const noseOffset = nose[0] - eyeCenter[0];
      const ratio = eyeWidth > 0 ? Math.abs(noseOffset) / eyeWidth : 0;

      if (ratio > 0.35) {
        lookingAway = true;
        headPose = noseOffset > 0 ? 'turned-right' : 'turned-left';
      } else if (ratio > 0.2) {
        headPose = noseOffset > 0 ? 'slight-right' : 'slight-left';
      }
    }

    return {
      attentive: !lookingAway,
      confidence: lookingAway ? 0.6 : 0.75,
      eyesVisible: Boolean(rightEye && leftEye),
      lookingAway,
      headPose,
      note: 'Estimates based on face landmark positions. Not a definitive attention measurement.'
    };
  }

  /* ── Phone Detection (COCO-SSD) ── */
  async function loadPhoneModel() {
    if (MODEL_STATE.phone.loaded || MODEL_STATE.phone.loading) return MODEL_STATE.phone.loaded;
    MODEL_STATE.phone.loading = true;
    try {
      const start = performance.now();
      const tfLoaded = await loadTensorFlow();
      if (!tfLoaded) throw new Error('TensorFlow.js is unavailable');
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js');
      if (!globalThis.cocoSsd) throw new Error('COCO-SSD model script did not load');
      MODEL_STATE.phone.model = await globalThis.cocoSsd.load({ base: 'mobilenet_v2' });
      MODEL_STATE.phone.loaded = true;
      perfStats.modelLoadTimeMs.phone = performance.now() - start;
      console.log(`MENTORA CV: COCO-SSD loaded in ${perfStats.modelLoadTimeMs.phone.toFixed(0)}ms`);
    } catch (error) {
      MODEL_STATE.phone.error = error.message;
      console.warn('MENTORA CV: Phone detection model load failed:', error.message);
    }
    MODEL_STATE.phone.loading = false;
    return MODEL_STATE.phone.loaded;
  }

  async function loadLandmarksModel() {
    if (MODEL_STATE.landmarks.loaded || MODEL_STATE.landmarks.loading) return MODEL_STATE.landmarks.loaded;
    MODEL_STATE.landmarks.loading = true;
    try {
      await loadTensorFlow();
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/face-landmarks-detection@1.0.6/dist/face-landmarks-detection.min.js');
      if (!globalThis.faceLandmarksDetection) throw new Error('Face landmarks model script did not load');
      const model = globalThis.faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh;
      MODEL_STATE.landmarks.model = await globalThis.faceLandmarksDetection.createDetector(model, { runtime: 'tfjs', refineLandmarks: true, modelType: 'full' });
      MODEL_STATE.landmarks.loaded = true;
    } catch (error) {
      MODEL_STATE.landmarks.error = error.message;
      console.warn('MENTORA CV: Face landmarks model load failed:', error.message);
    }
    MODEL_STATE.landmarks.loading = false;
    return MODEL_STATE.landmarks.loaded;
  }

  const distance = (a, b) => Math.hypot((a?.[0] ?? 0) - (b?.[0] ?? 0), (a?.[1] ?? 0) - (b?.[1] ?? 0));
  const eyeAspectRatio = points => {
    if (!points || points.length < 6 || points.some(point => !point)) return null;
    return (distance(points[1], points[5]) + distance(points[2], points[4])) / Math.max(0.001, 2 * distance(points[0], points[3]));
  };

  async function detectAttention(videoElement) {
    if (!MODEL_STATE.landmarks.loaded && !(await loadLandmarksModel())) return { available: false, eyesClosed: false, confidence: 0, error: MODEL_STATE.landmarks.error };
    try {
      const start = performance.now();
      const predictions = await MODEL_STATE.landmarks.model.estimateFaces(videoElement, { flipHorizontal: false });
      perfStats.landmarksInferenceMs = performance.now() - start;
      const keypoints = predictions[0]?.keypoints ?? [];
      const point = index => keypoints[index] ? [keypoints[index].x, keypoints[index].y] : null;
      const left = [33, 160, 158, 133, 153, 144].map(point);
      const right = [362, 385, 387, 263, 373, 380].map(point);
      const leftEar = eyeAspectRatio(left);
      const rightEar = eyeAspectRatio(right);
      const ear = leftEar !== null && rightEar !== null ? (leftEar + rightEar) / 2 : null;
      return { available: true, detected: predictions.length > 0, eyesClosed: ear !== null && ear < 0.18, confidence: predictions[0]?.score ?? (predictions.length ? 0.75 : 0), ear, inferenceMs: perfStats.landmarksInferenceMs, error: null };
    } catch (error) {
      return { available: false, eyesClosed: false, confidence: 0, error: error.message };
    }
  }

  async function detectPhone(videoElement) {
    if (!MODEL_STATE.phone.loaded) {
      const loaded = await loadPhoneModel();
      if (!loaded) return { detected: false, confidence: 0, bbox: null, error: MODEL_STATE.phone.error };
    }
    try {
      const start = performance.now();
      const predictions = await MODEL_STATE.phone.model.detect(videoElement);
      perfStats.phoneInferenceMs = performance.now() - start;
      perfStats.totalPhoneInferences++;
      perfStats.lastPhoneDetection = new Date().toISOString();

      /* Filter for phone/cell phone class */
      const objects = predictions.filter(p => p.score > 0.4).map(p => ({ class: p.class, confidence: p.score, bbox: { x: p.bbox[0], y: p.bbox[1], width: p.bbox[2], height: p.bbox[3] } }));
      const phoneDetections = objects.filter(p => p.class === 'cell phone');

      /* Temporal smoothing */
      const hasPhone = phoneDetections.length > 0 && phoneDetections[0].score > 0.4;
      phoneDetectionBuffer.push(hasPhone);
      if (phoneDetectionBuffer.length > PHONE_SMOOTHING_WINDOW) phoneDetectionBuffer.shift();
      const smoothedDetection = phoneDetectionBuffer.filter(Boolean).length >= Math.ceil(PHONE_SMOOTHING_WINDOW * 0.6);

      if (smoothedDetection && phoneDetections.length > 0) {
        const best = phoneDetections[0];
        return {
          detected: true,
          confidence: best.score,
          bbox: { x: best.bbox[0], y: best.bbox[1], width: best.bbox[2], height: best.bbox[3] },
          class: best.class,
          inferenceMs: perfStats.phoneInferenceMs,
          smoothed: true,
          objects,
          error: null
        };
      }

      return { detected: false, confidence: 0, bbox: null, objects, inferenceMs: perfStats.phoneInferenceMs, error: null };
    } catch (error) {
      return { detected: false, confidence: 0, bbox: null, error: error.message };
    }
  }

  /* ── Draw detection overlays ── */
  function drawOverlays(overlayElement, faceResult, phoneResult, videoWidth, videoHeight) {
    if (!overlayElement) return;
    overlayElement.innerHTML = '';
    const scaleX = overlayElement.offsetWidth / (videoWidth || 1);
    const scaleY = overlayElement.offsetHeight / (videoHeight || 1);

    if (faceResult?.faces) {
      for (const face of faceResult.faces) {
        if (!face.bbox) continue;
        const box = document.createElement('div');
        box.className = 'cv-box';
        box.style.left = (face.bbox.x * scaleX) + 'px';
        box.style.top = (face.bbox.y * scaleY) + 'px';
        box.style.width = (face.bbox.width * scaleX) + 'px';
        box.style.height = (face.bbox.height * scaleY) + 'px';
        const label = document.createElement('div');
        label.className = 'cv-label';
        label.textContent = `Face ${(face.confidence * 100).toFixed(0)}%`;
        box.appendChild(label);
        overlayElement.appendChild(box);
      }
    }

    for (const object of phoneResult?.objects ?? []) {
      const box = document.createElement('div');
      box.className = `cv-box${object.class === 'cell phone' ? ' phone' : ''}`;
      box.style.left = (object.bbox.x * scaleX) + 'px';
      box.style.top = (object.bbox.y * scaleY) + 'px';
      box.style.width = (object.bbox.width * scaleX) + 'px';
      box.style.height = (object.bbox.height * scaleY) + 'px';
      const label = document.createElement('div');
      label.className = 'cv-label';
      label.textContent = `${object.class} ${(object.confidence * 100).toFixed(0)}%`;
      box.appendChild(label);
      overlayElement.appendChild(box);
    }
  }

  /* ── Public API ── */
  globalThis.MentoraCVModels = {
    detectFace,
    detectPhone,
    detectAttention,
    estimateAttention,
    drawOverlays,
    loadFaceModel,
    loadPhoneModel,
    get faceModelLoaded() { return MODEL_STATE.face.loaded; },
    get phoneDetectionAvailable() { return MODEL_STATE.phone.loaded; },
    get faceModelError() { return MODEL_STATE.face.error; },
    get phoneModelError() { return MODEL_STATE.phone.error; },
    get landmarksModelError() { return MODEL_STATE.landmarks.error; },
    get performanceStats() { return { ...perfStats }; },
    get modelState() {
      return {
        face: { loaded: MODEL_STATE.face.loaded, loading: MODEL_STATE.face.loading, error: MODEL_STATE.face.error },
        phone: { loaded: MODEL_STATE.phone.loaded, loading: MODEL_STATE.phone.loading, error: MODEL_STATE.phone.error },
        landmarks: { loaded: MODEL_STATE.landmarks.loaded, loading: MODEL_STATE.landmarks.loading, error: MODEL_STATE.landmarks.error }
      };
    }
  };

  /* Preload models after page load (non-blocking) */
  if (document.readyState === 'complete') {
    setTimeout(() => { loadFaceModel(); loadPhoneModel(); loadLandmarksModel(); }, 2000);
  } else {
    window.addEventListener('load', () => {
      setTimeout(() => { loadFaceModel(); loadPhoneModel(); loadLandmarksModel(); }, 2000);
    });
  }
})();
