'use strict';
/* Wiggle World - frame-differencing motion tracker.
   Cheap, robust, works for any number of people. Drives particles and
   scene reactions. Pose keypoints get injected on top of these points. */

const Motion = {
  video: null,
  gw: 64, gh: 48, prev: null, off: null, octx: null,
  points: [], energy: 0, threshold: 26, ready: false, touchMode: false,
  touchPts: [],

  stream: null, generation: 0, lastSample: 0, lastVideoTime: -1, onLost: null,
  stopCamera(){
    this.generation++;
    this.ready = false;
    if (this.stream) this.stream.getTracks().forEach(track => track.stop());
    this.stream = null;
    for (const id of ['cam','preview']){
      const video = document.getElementById(id);
      if (video){ video.pause(); video.srcObject = null; }
    }
    this.prev = null; this.points.length = 0; this.energy = 0;
    this.lastSample = 0; this.lastVideoTime = -1; this.motionCount = 0; this.touchPts.length = 0;
  },
  async startCamera(){
    this.stopCamera();
    const generation = this.generation;
    this.video = document.getElementById('cam');
    if (!window.isSecureContext) throw new DOMException('Camera requires HTTPS','SecurityError');
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('Camera API not available','NotSupportedError');
    const policy = document.permissionsPolicy || document.featurePolicy;
    if (policy?.allowsFeature && !policy.allowsFeature('camera'))
      throw new DOMException('Camera blocked by embedding policy','PolicyBlockedError');
    const active = () => this.generation === generation;
    let stream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 }, facingMode: { ideal: 'user' } }, audio: false
        });
      } catch (err) {
        if (!active() || !['OverconstrainedError','ConstraintNotSatisfiedError'].includes(err.name)) throw err;
        stream = await navigator.mediaDevices.getUserMedia({video:true,audio:false});
      }
      if (!active()) throw new DOMException('Camera start canceled','AbortError');
      this.stream = stream;
      this.video.muted = true; this.video.defaultMuted = true; this.video.playsInline = true; this.video.autoplay = true;
      this.video.srcObject = stream;
      // Safari may resolve play() before a usable frame exists. Bound the wait.
      let timer;
      try {
        await Promise.race([this.video.play(), new Promise((_, reject) => { timer = setTimeout(() => reject(new DOMException('Video playback timed out','TimeoutError')), 8000); })]);
      } finally { clearTimeout(timer); }
      const deadline = performance.now() + 8000;
      while (active() && (this.video.readyState < 2 || !this.video.videoWidth)){
        if (performance.now() > deadline) throw new DOMException('No camera frames received','TimeoutError');
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (!active()) throw new DOMException('Camera start canceled','AbortError');
      this.off = document.createElement('canvas');
      this.off.width = this.gw; this.off.height = this.gh;
      this.octx = this.off.getContext('2d', { willReadFrequently: true });
      if (!this.octx) throw new Error('Camera canvas unavailable');
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (active()){ this.stopCamera(); if (this.onLost) this.onLost(); }
      }));
      this.ready = true;
    } catch (err) {
      if (active()) this.stopCamera();
      else if (stream) stream.getTracks().forEach(track => track.stop());
      throw err;
    }
  },

  sample(W, H){
    if (this.touchMode){
      this.points.length = 0; this.energy = 0;
      const now = performance.now();
      this.touchPts = this.touchPts.filter(p => now - p.t < 350);
      for (const p of this.touchPts) this.points.push({ x: p.x, y: p.y, s: 1 });
      this.energy = this.points.length ? 0.4 : 0;
      return;
    }
    if (!this.ready || this.video.readyState < 2){this.points.length=0;this.energy=0;return;}
    const now = performance.now();
    if (now - this.lastSample < 1000 / 24 || this.lastVideoTime === this.video.currentTime){
      // Pose points are injected after sample(); remove them on repeated frames.
      this.points.length = Math.min(this.points.length, this.motionCount || 0); return;
    }
    this.lastSample = now; this.lastVideoTime = this.video.currentTime;
    this.points.length = 0; this.energy = 0;
    let data;
    try { this.octx.drawImage(this.video, 0, 0, this.gw, this.gh); data = this.octx.getImageData(0, 0, this.gw, this.gh).data; }
    catch (err){ this.motionCount = 0; return; }
    const n = this.gw * this.gh;
    const first = !this.prev;
    if (first) this.prev = new Uint8ClampedArray(n);
    let hits = 0;
    for (let i = 0; i < n; i++){
      const j = i * 4;
      const gray = (data[j] * 3 + data[j + 1] * 4 + data[j + 2]) >> 3;
      const diff = Math.abs(gray - this.prev[i]);
      this.prev[i] = gray;
      if (!first && diff > this.threshold){
        hits++;
        if (this.points.length < 140){
          const gx = i % this.gw, gy = (i / this.gw) | 0;
          // Mirror horizontally so movement matches the screen
          this.points.push({ x: (1 - gx / this.gw) * W, y: (gy / this.gh) * H, s: diff / 255 });
        }
      }
    }
    this.energy = Math.min(1, hits / (n * 0.12));
    this.motionCount = this.points.length;
  },

  nearest(x, y, radius){
    const r2 = radius * radius; let best = null, bd = r2;
    for (const p of this.points){
      const dx = x - p.x, dy = y - p.y, d = dx * dx + dy * dy;
      if (d < bd){ bd = d; best = p; }
    }
    return best;
  }
};
