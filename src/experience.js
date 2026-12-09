(() => {
  const {
    Raycaster,
    LinearToneMapping,
    CanvasTexture,
    Box3,
    GLTFLoader,
    Vector3,
    MeshBasicMaterial,
    Scene,
    OrthographicCamera,
    Group,
    PMREMGenerator,
    WebGLRenderer,
    RoomEnvironment,
    ACESFilmicToneMapping,
    Vector2,
    SRGBColorSpace,
  } = window.virtualAngelThree;
  const media = window.virtualAngelMedia;
  const decodeBase64 = (data) =>
    Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
  const gestureSoundBytes = decodeBase64(media.gestureSound);
  const entranceCrossBytes = decodeBase64(media.entranceCross);

  const gestureSteps = [
    { label: "Prayer", instruction: "Press your palms together." },
    { label: "Heart", instruction: "Make a heart at chest level." },
    { label: "Surrender", instruction: "Raise both hands above your head." },
  ];
  const effectDurationMs = 2900;
  const gestureHoldMs = 1000;
  const minimumConfidence = 0.83;
  const renderIntervalMs = 42;
  const predictionIntervalMs = 115;

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.onload = () => resolve(script);
      script.onerror = () => {
        script.remove();
        reject(new Error("Could not load " + url));
      };
      document.head.append(script);
    });
  }

  async function loadGestureModel() {
    if (!window.tf) await loadScript("assets/vendor/tf.min.js");
    if (!window.tmImage)
      await loadScript("assets/vendor/teachablemachine-image.min.js");

    if (location.protocol !== "file:") {
      return window.tmImage.load(
        "assets/gesture/model.json",
        "assets/gesture/metadata.json",
      );
    }

    await loadScript("assets/offline/gesture-local.js");
    const { model, metadata, weights } = window.virtualAngelGestureData;
    delete window.virtualAngelGestureData;
    return window.tmImage.loadFromFiles(
      new File([model], "model.json", { type: "application/json" }),
      new File([decodeBase64(weights)], "weights.bin", {
        type: "application/octet-stream",
      }),
      new File([metadata], "metadata.json", { type: "application/json" }),
    );
  }

  // Each CRT uses the same geometry. Transfer the central display into each side CRT.
  function createSideScreens(scene, centralScreen) {
    const televisions = new Map();
    scene.traverse((object) => {
      if (object.isMesh)
        televisions.set(object.name.replaceAll(".", ""), object);
    });
    const reference = televisions.get("Cylinder_1_0001");
    if (!reference) return [];

    scene.updateMatrixWorld(true);
    const screenInTelevision = reference.matrixWorld
      .clone()
      .invert()
      .multiply(centralScreen.matrixWorld);
    const worldToScene = scene.matrixWorld.clone().invert();
    const televisionsByPulseOrder = [
      ["Cylinder_1_0003", 0xadcaf2],
      ["Cylinder_1_0002", 0xc7b7e9],
      ["Cylinder_1_0", 0xafdcda],
      ["Cylinder_1_0004", 0xbab9f0],
    ];
    return televisionsByPulseOrder.flatMap(([name, color]) => {
      const television = televisions.get(name);
      if (!television) return [];
      const screen = centralScreen.clone(false);
      screen.name = "Side screen light";
      screen.material = new MeshBasicMaterial({
        color,
        side: centralScreen.material.side,
        transparent: true,
        opacity: 0,
        toneMapped: false,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      screen.matrixAutoUpdate = false;
      screen.matrix
        .copy(worldToScene)
        .multiply(television.matrixWorld)
        .multiply(screenInTelevision);
      screen.matrix.scale(new Vector3(0.94, 1, 0.94));
      screen.visible = false;
      scene.add(screen);
      return [screen];
    });
  }

  const sideScreenPulse = [
    { stagger: 0.16, duration: 0.24, strength: 0.32 },
    { stagger: 0.1, duration: 0.34, strength: 0.37 },
    { stagger: 0.045, duration: 0.58, strength: 0.43 },
  ];

  function updateSideScreens(
    screens,
    stage,
    stepIndex,
    progress,
    reduceMotion,
  ) {
    for (const [index, screen] of screens.entries()) {
      let opacity = 0;
      if (stage === "complete") {
        opacity = 0.1;
      } else if (stage === "effect") {
        if (reduceMotion) {
          opacity = 0.13;
        } else {
          const { stagger, duration, strength } = sideScreenPulse[stepIndex];
          const phase = (progress - 0.1 - index * stagger) / duration;
          if (phase > 0 && phase < 1)
            opacity = strength * Math.sin(phase * Math.PI);
        }
      }
      screen.material.opacity = opacity;
      screen.visible = opacity > 0;
    }
  }

  function setupTelevision({
    scene: i,
    camera: e,
    canvas: t,
    drawRoom: n,
    recenter: s,
  }) {
    let r = i.getObjectByName("Plane");
    if (!r?.isMesh || !r.material.emissiveIntensity)
      throw new Error("Could not locate the central television screen.");
    let o = document.querySelector("#tv-action"),
      a = document.querySelector("#tv-status"),
      c = document.querySelector("#gesture-instruction"),
      l = document.querySelector("#ritual-restart"),
      h = document.querySelector("#gesture-progress"),
      u = document.querySelector("#room-title"),
      { fontStyle: d, fontFamily: p } = getComputedStyle(u),
      g = document.querySelector("#tv-audio"),
      cameraVideo = document.querySelector("#tv-camera"),
      effectsCanvas = document.querySelector("#room-effects"),
      effectsContext = effectsCanvas.getContext("2d"),
      screenCanvas = document.createElement("canvas");
    screenCanvas.width = 720;
    screenCanvas.height = 560;
    let screenContext = screenCanvas.getContext("2d"),
      v = document.createElement("canvas");
    v.width = screenCanvas.width;
    v.height = screenCanvas.height;
    let N = v.getContext("2d"),
      T = document.createElement("canvas");
    T.width = 144;
    T.height = 112;
    let E = T.getContext("2d"),
      U = E.createImageData(T.width, T.height);
    for (let I = 0; I < U.data.length; I += 4) {
      let J = Math.floor(Math.random() * 255);
      U.data.set([J, J, J, 255], I);
    }
    E.putImageData(U, 0, 0);
    const sideScreens = createSideScreens(i, r);
    let screenTexture = new CanvasTexture(screenCanvas);
    screenTexture.flipY = !1;
    screenTexture.colorSpace = SRGBColorSpace;
    r.material = new MeshBasicMaterial({
      map: screenTexture,
      toneMapped: !1,
    });
    let wingsImage = new Image();
    wingsImage.src =
      location.protocol === "file:" ? media.wings : "assets/angel-wings.png";
    let angelImage = new Image();
    angelImage.src =
      location.protocol === "file:"
        ? media.revealedAngel
        : "assets/angel-revealed.png";
    let Y = new Raycaster(),
      k = new Vector2(),
      q = i.getObjectByName("Point"),
      te = q?.intensity ?? 0,
      G = matchMedia("(prefers-reduced-motion: reduce)"),
      ne = Array.from({ length: 92 }, () => [
        Math.random(),
        Math.random(),
        Math.random(),
      ]),
      V = [],
      stage = "idle",
      stepIndex = 0,
      cameraStream,
      cameraSessionId = 0,
      gestureModel,
      gestureHeldSince = null,
      lastPredictionAt = 0,
      effectStartedAt = 0,
      lastRenderAt = 0,
      animationFrameId,
      Te,
      Be,
      tt;
    function setStage(I, J = "") {
      stage = I;
      I === "effect" &&
        stepIndex === 0 &&
        (V = Array.from({ length: 32 }, () => {
          let X = Math.random() * 0.44,
            j = Math.random();
          return {
            left: 0.08 + Math.random() * 0.84,
            top: 0.12 + Math.random() * 0.63 + j * 0.17,
            proximity: j,
            radius: (0.018 + Math.random() * 0.014) * (0.48 + j * 1.25),
            start: X,
            duration: Math.min(1 - X, 0.43 + Math.random() * 0.3),
            drift: (Math.random() - 0.5) * 0.06,
          };
        }).sort((X, j) => X.proximity - j.proximity));
      effectsCanvas.hidden = I !== "effect";
      u.hidden = I !== "idle" && I !== "complete";
      u.textContent = I === "complete" ? "I SEE YOU" : "COME CLOSER";
      c.textContent = I === "live" ? gestureSteps[stepIndex].instruction : "";
      l.hidden = I !== "complete";
      h.hidden = I !== "live";
      h.value = 0;
      a.textContent = I === "live" ? "" : J;
      o.textContent = {
        idle: "Select the central television",
        invitation: "Begin today\u2019s devotion \xB7 Enable camera",
        loading: "Cancel",
        live: "Turn off camera",
        effect: "Turn off camera",
        complete: "Start again",
      }[I];
      q && (q.intensity = te);
      drawTelevision(performance.now());
    }
    function stopCamera() {
      cameraSessionId++;
      cameraStream?.getTracks().forEach((I) => I.stop());
      cameraStream = void 0;
      cameraVideo.srcObject = null;
      gestureHeldSince = null;
    }
    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStage(
          "invitation",
          "Open this page over HTTPS or localhost to use your camera.",
        );
        return;
      }
      let I = ++cameraSessionId;
      setStage("loading", "Allow camera access to begin.");
      try {
        let J = await navigator.mediaDevices.getUserMedia({
          audio: !1,
          video: { facingMode: "user" },
        });
        if (cameraSessionId !== I) {
          J.getTracks().forEach((X) => X.stop());
          return;
        }
        cameraStream = J;
        for (let X of J.getVideoTracks())
          X.addEventListener("ended", () => {
            I === cameraSessionId &&
              (stopCamera(),
              setStage("invitation", "The camera disconnected."));
          });
        if (
          ((cameraVideo.srcObject = J),
          await cameraVideo.play(),
          gestureModel ||
            (gestureModel = loadGestureModel().catch((X) => {
              throw ((gestureModel = void 0), X);
            })),
          await gestureModel,
          cameraSessionId !== I)
        )
          return;
        stepIndex = 0;
        lastPredictionAt = 0;
        setStage("live");
      } catch (J) {
        if (cameraSessionId !== I) return;
        stopCamera();
        let X =
          J.name === "NotAllowedError"
            ? "Camera access was declined."
            : "Could not start gesture recognition. Try again.";
        setStage("invitation", X);
        console.warn("Television camera:", J);
      }
    }
    function playTelevisionSound() {
      return ((g.currentTime = 0), g.play());
    }
    function prepareGestureAudio() {
      try {
        let I = window.AudioContext ?? window.webkitAudioContext;
        if (!I) return;
        Te ??= new I();
        Te.state !== "running" &&
          Te.resume().catch((J) =>
            console.warn("Gesture audio activation:", J),
          );
        Be ??= Te.decodeAudioData(gestureSoundBytes.slice().buffer).catch(
          (J) => (console.warn("Gesture audio decoding:", J), null),
        );
      } catch (I) {
        console.warn("Gesture audio setup:", I);
      }
    }
    async function playGestureSound() {
      try {
        g.pause();
        await playTelevisionSound();
        return;
      } catch (X) {
        console.warn("Gesture media playback:", X);
      }
      let I = await Be;
      if (!I || Te.state !== "running") return;
      tt?.stop();
      let J = Te.createBufferSource();
      J.buffer = I;
      J.connect(Te.destination);
      J.onended = () => {
        (J.disconnect(), tt === J && (tt = void 0));
      };
      J.start();
      tt = J;
    }
    function inviteCamera() {
      stage === "idle" &&
        (prepareGestureAudio(),
        playTelevisionSound().catch((I) =>
          console.warn("Television sound:", I),
        ),
        s(),
        setStage("invitation", "The camera preview stays on this device."),
        o.focus({ preventScroll: !0 }));
    }
    function handleTelevisionClick() {
      stage === "idle"
        ? inviteCamera()
        : stage === "invitation"
          ? (prepareGestureAudio(), startCamera())
          : (stopCamera(), setStage("invitation"));
    }
    o.addEventListener("click", handleTelevisionClick);
    l.addEventListener("click", () => {
      (handleTelevisionClick(), o.focus({ preventScroll: !0 }));
    });
    window.addEventListener("pagehide", () => {
      (stage === "loading" || stage === "live" || stage === "effect") &&
        (stopCamera(), setStage("invitation"));
    });
    function drawScreenText(I, J, X = 30, j = "#e7fff6") {
      screenContext.fillStyle = j;
      screenContext.font = `${d} ${X}px ${p}`;
      screenContext.textAlign = "center";
      screenContext.fillText(
        I,
        screenCanvas.width / 2,
        J,
        screenCanvas.width - 50,
      );
    }
    function drawAngel(I, J, X = 0) {
      if (J <= 0 || !I.complete || !I.naturalWidth) return;
      screenContext.save();
      screenContext.globalAlpha = J;
      screenContext.filter = "blur(" + X + "px)";
      let j = Math.max(
          screenCanvas.width / I.naturalWidth,
          screenCanvas.height / I.naturalHeight,
        ),
        ce = I.naturalWidth * j,
        Q = I.naturalHeight * j;
      screenContext.drawImage(
        I,
        (screenCanvas.width - ce) / 2,
        (screenCanvas.height - Q) * 0.65,
        ce,
        Q,
      );
      screenContext.restore();
    }
    function drawScreenGlitch(I, J) {
      let { width: X, height: j } = screenCanvas;
      N.drawImage(screenCanvas, 0, 0);
      let ce = ((I * 0.42) % (j + 80)) - 40;
      screenContext.save();
      for (let ge = 0; ge < 7; ge++) {
        let we = Math.floor((ce + ge * 61 + j) % j),
          pe = Math.min(j - we, 4 + ge * 2),
          Le = Math.round(Math.sin(I / 29 + ge * 2) * (9 + ge * 4) * J);
        screenContext.fillStyle = "#080815";
        screenContext.fillRect(0, we, X, pe);
        screenContext.drawImage(v, 0, we, X, pe, Le, we, X, pe);
        screenContext.globalAlpha = J * 0.22;
        screenContext.fillStyle = ge % 2 ? "#d28abf" : "#90e2cd";
        screenContext.fillRect(0, we, X, 2);
        screenContext.globalAlpha = 1;
      }
      let Q = screenContext.createLinearGradient(0, ce - 25, 0, ce + 23);
      Q.addColorStop(0, "transparent");
      Q.addColorStop(0.48, "rgba(7, 9, 20, .47)");
      Q.addColorStop(0.56, "rgba(199, 217, 206, .26)");
      Q.addColorStop(1, "transparent");
      screenContext.globalAlpha = J;
      screenContext.fillStyle = Q;
      screenContext.fillRect(0, ce - 25, X, 48);
      screenContext.globalAlpha = J * 0.17;
      let re = Math.floor(I / 38) % 12;
      screenContext.drawImage(
        T,
        re,
        re,
        T.width - 12,
        T.height - 12,
        0,
        0,
        X,
        j,
      );
      screenContext.restore();
    }
    function drawRoomEffect(I, J) {
      let X = effectsCanvas.getBoundingClientRect(),
        j = Math.min(window.devicePixelRatio || 1, 2),
        ce = Math.round(X.width * j),
        Q = Math.round(X.height * j);
      (effectsCanvas.width !== ce || effectsCanvas.height !== Q) &&
        ((effectsCanvas.width = ce), (effectsCanvas.height = Q));
      effectsContext.clearRect(0, 0, ce, Q);
      let re = t.getBoundingClientRect(),
        ge = Math.min(ce, Q),
        we = Math.sin(J * Math.PI),
        pe = G.matches ? 0.65 : J;
      if ((effectsContext.save(), stepIndex === 0))
        for (let {
          left: Le,
          top: Re,
          radius: Xe,
          start: C,
          duration: oe,
          drift: H,
          proximity: K,
        } of V) {
          let ae = (J - C) / oe;
          if (ae <= 0 || ae >= 1) continue;
          let le = G.matches ? 0 : ae * ae * (3 - 2 * ae),
            Ee = 0.35 + K * 0.65,
            qe = (Le + H * le * Ee) * ce,
            it = (Re - 0.04 * le * Ee) * Q,
            Qe = G.matches ? 1 : 0.12 + ae * 1.5,
            mt = ge * Xe * Qe,
            xt = effectsContext.createRadialGradient(
              qe - mt * 0.23,
              it - mt * 0.28,
              0,
              qe,
              it,
              mt,
            );
          xt.addColorStop(0, "rgba(242, 255, 249, .95)");
          xt.addColorStop(0.6 - K * 0.3, "rgba(211, 255, 239, .68)");
          xt.addColorStop(0.85 - K * 0.24, "rgba(184, 224, 210, .28)");
          xt.addColorStop(1, "rgba(184, 224, 210, 0)");
          effectsContext.globalAlpha =
            Math.sin(ae * Math.PI) * (0.35 + K * 0.65);
          effectsContext.fillStyle = xt;
          effectsContext.beginPath();
          effectsContext.arc(qe, it, mt, 0, Math.PI * 2);
          effectsContext.fill();
        }
      else if (stepIndex === 1) {
        let Le = Math.min(1, J / 0.3),
          Re = Math.max(0, (J - 0.55) / 0.45),
          Xe = Re * Re * (3 - 2 * Re),
          C = Le * (1 - Xe),
          oe = G.matches ? 0 : ge * (0.48 * (1 - Le) ** 2 + 0.34 * Xe),
          H = G.matches ? 0 : 0.045 * Math.sin(J * Math.PI * 4) * C,
          K = ge * 0.018 * (1 + H);
        effectsContext.shadowColor = "#c2a3ff";
        effectsContext.shadowBlur = 16 * j;
        for (let [ae, [le, Ee, qe]] of ne.entries()) {
          let it = (ae / ne.length) * Math.PI * 2,
            Qe = ce / 2 + K * 16 * Math.sin(it) ** 3,
            mt =
              Q * 0.47 -
              K *
                (13 * Math.cos(it) -
                  5 * Math.cos(2 * it) -
                  2 * Math.cos(3 * it) -
                  Math.cos(4 * it));
          effectsContext.globalAlpha = C * (0.78 + le * 0.22);
          effectsContext.fillStyle = qe > 0.5 ? "#eadcff" : "#d6fff0";
          effectsContext.beginPath();
          let xt = (2.8 + Ee * 3.8) * j;
          effectsContext.arc(
            Qe + (Ee - 0.5) * oe,
            mt + (qe - 0.58) * oe,
            xt,
            0,
            Math.PI * 2,
          );
          effectsContext.fill();
        }
      } else {
        let Le = (re.left - X.left) * j,
          Re = (re.top - X.top) * j,
          Xe = re.width * j,
          C = re.height * j;
        for (let oe = 0; oe < 8; oe++) {
          let [H, K, ae] = ne[oe],
            le = (H + pe * 0.6) % 1,
            Ee = (0.012 + K * 0.035) * Q,
            qe = le * Q,
            it = G.matches ? 0 : Math.sin(I / 37 + oe * 2) * ce * 0.04 * we;
          effectsContext.save();
          effectsContext.beginPath();
          effectsContext.rect(0, qe, ce, Ee);
          effectsContext.clip();
          effectsContext.globalAlpha = we * 0.65;
          effectsContext.drawImage(t, Le + it, Re, Xe, C);
          effectsContext.globalAlpha = we * 0.22;
          effectsContext.fillStyle = ae > 0.5 ? "#9b7ede" : "#b8e0d2";
          effectsContext.fillRect(0, qe, ce, Ee);
          effectsContext.restore();
        }
      }
      effectsContext.restore();
    }
    function drawTelevision(I) {
      let J =
          stage === "effect"
            ? Math.max(0, Math.min(1, (I - effectStartedAt) / effectDurationMs))
            : 0,
        X = screenCanvas.width,
        j = screenCanvas.height;
      if (
        ((screenContext.fillStyle = "#080815"),
        screenContext.fillRect(0, 0, X, j),
        stage === "idle")
      ) {
        let ce = screenContext.createRadialGradient(
          X / 2,
          j / 2,
          45,
          X / 2,
          j / 2,
          X * 0.57,
        );
        ce.addColorStop(0, "#b8e0d2");
        ce.addColorStop(1, "#7d9caa");
        screenContext.fillStyle = ce;
        screenContext.fillRect(0, 0, X, j);
        let Q = (I % 1900) - 920,
          re = 850;
        !G.matches &&
          Q > 0 &&
          Q < re &&
          drawScreenGlitch(I, Math.sin((Q / re) * Math.PI) * 0.88);
      } else if (stage === "invitation" || stage === "loading")
        (drawScreenText(
          stage === "loading" ? "CONNECTING\u2026" : "TODAY\u2019S DEVOTION",
          277,
          47,
        ),
          drawScreenText(
            stage === "loading"
              ? "WAITING FOR CAMERA"
              : "CLICK TO ENABLE CAMERA",
            330,
            25,
            "#bda7e7",
          ),
          stage === "invitation" &&
            a.textContent &&
            drawScreenText(a.textContent, 385, 21));
      else if (stage === "live") {
        if (
          cameraVideo.readyState >= 2 &&
          cameraVideo.videoWidth > 0 &&
          cameraVideo.videoHeight > 0
        ) {
          screenContext.save();
          screenContext.globalAlpha = 0.62;
          screenContext.translate(X, 0);
          screenContext.scale(-1, 1);
          let ce = Math.max(
              X / cameraVideo.videoWidth,
              j / cameraVideo.videoHeight,
            ),
            Q = cameraVideo.videoWidth * ce,
            re = cameraVideo.videoHeight * ce;
          screenContext.drawImage(
            cameraVideo,
            (X - Q) / 2,
            (j - re) / 2,
            Q,
            re,
          );
          screenContext.restore();
        }
        h.value =
          gestureHeldSince === null
            ? 0
            : Math.min(1, (I - gestureHeldSince) / 1e3);
      } else if (stage === "effect") {
        let ce = J;
        stepIndex === 0
          ? drawAngel(wingsImage, ce ** 2 * 0.23, 22 - ce * 6)
          : stepIndex === 1
            ? drawAngel(wingsImage, 0.23 + ce * 0.73, (1 - ce) * 16)
            : (drawAngel(wingsImage, 0.96 * (1 - ce)),
              drawAngel(angelImage, ce, (1 - ce) * 6));
        q &&
          !G.matches &&
          (q.intensity = te * (1 + 0.7 * Math.sin(ce * Math.PI)));
      } else stage === "complete" && drawAngel(angelImage, 1);
      if (!G.matches && (stage === "effect" || stage === "complete")) {
        let ce = ((I - effectStartedAt) % 1900) / 1900;
        ce > 0.27 &&
          ce < 0.55 &&
          drawScreenGlitch(I, 0.57 * Math.sin(((ce - 0.27) / 0.28) * Math.PI));
      }
      screenContext.fillStyle = "rgba(14, 12, 29, .12)";
      for (let ce = 0; ce < j; ce += 5) screenContext.fillRect(0, ce, X, 2);
      screenTexture.needsUpdate = !0;
      updateSideScreens(sideScreens, stage, stepIndex, J, G.matches);
      n();
      stage === "effect" && drawRoomEffect(I, J);
    }
    function resumeGestureCamera() {
      const cameraSession = cameraSessionId;
      setStage("live");
      cameraVideo.play().catch((error) => {
        if (cameraSessionId !== cameraSession || stage !== "live") return;
        stopCamera();
        setStage(
          "invitation",
          "Camera paused. Click the television to try again.",
        );
        console.warn("Could not resume the gesture camera:", error);
      });
    }
    async function updateFrame(now) {
      animationFrameId = undefined;
      if (document.hidden) return;

      try {
        if (now - lastRenderAt >= renderIntervalMs) {
          lastRenderAt = now;
          if (["idle", "live", "effect", "complete"].includes(stage)) {
            drawTelevision(now);
          }
        }

        if (
          stage === "live" &&
          cameraVideo.readyState >= 2 &&
          now - lastPredictionAt >= predictionIntervalMs
        ) {
          lastPredictionAt = now;
          const sessionAtStart = cameraSessionId;

          try {
            const predictions = await (
              await gestureModel
            ).predict(cameraVideo, true);
            if (stage === "live" && sessionAtStart === cameraSessionId) {
              const best = predictions.reduce((highest, prediction) =>
                prediction.probability > highest.probability
                  ? prediction
                  : highest,
              );
              const step = gestureSteps[stepIndex];

              if (
                best.className === step.label &&
                best.probability >= minimumConfidence
              ) {
                const recognizedAt = performance.now();
                gestureHeldSince ??= recognizedAt;
                if (recognizedAt - gestureHeldSince >= gestureHoldMs) {
                  effectStartedAt = recognizedAt;
                  setStage("effect", step.label + " received.");
                  playGestureSound().catch((error) =>
                    console.warn("Gesture audio playback:", error),
                  );
                }
              } else {
                gestureHeldSince = null;
              }
            }
          } catch (error) {
            if (cameraSessionId === sessionAtStart) {
              stopCamera();
              setStage("invitation", "Recognition stopped. Try again.");
              console.warn("Gesture recognition:", error);
            }
          }
        }

        if (stage === "effect" && now - effectStartedAt >= effectDurationMs) {
          gestureHeldSince = null;
          stepIndex += 1;
          if (stepIndex < gestureSteps.length) {
            resumeGestureCamera();
          } else {
            stopCamera();
            setStage("complete", "I see you");
          }
        }
      } finally {
        animationFrameId ??= requestAnimationFrame(updateFrame);
      }
    }

    return (
      document.addEventListener("visibilitychange", () => {
        gestureHeldSince = null;
        document.hidden ||
          (animationFrameId ??= requestAnimationFrame(updateFrame));
      }),
      (animationFrameId = requestAnimationFrame(updateFrame)),
      (o.hidden = !1),
      setStage("idle"),
      function (J) {
        let X = t.getBoundingClientRect();
        k.set(
          ((J.clientX - X.left) / X.width) * 2 - 1,
          1 - ((J.clientY - X.top) / X.height) * 2,
        );
        Y.setFromCamera(k, e);
        Y.intersectObject(r, !1).length && handleTelevisionClick();
      }
    );
  }

  async function loadRitualRoom(loader) {
    if (location.protocol !== "file:") {
      return loader.loadAsync("assets/ritual-room.glb");
    }

    // Keep each local preview payload small enough to upload through GitHub.
    const firstPart = await loadScript("assets/offline/ritual-room-part-1.js");
    const secondPart = await loadScript("assets/offline/ritual-room-part-2.js");
    const roomData = decodeBase64(
      window.virtualAngelRoomPart1 + window.virtualAngelRoomPart2,
    );
    delete window.virtualAngelRoomPart1;
    delete window.virtualAngelRoomPart2;
    firstPart.remove();
    secondPart.remove();
    return loader.parseAsync(roomData.buffer, "");
  }

  var sanctuary = document.querySelector("#ritual"),
    roomCanvas = document.querySelector("#room-canvas"),
    roomStatus = document.querySelector("#room-status");

  sanctuary.addEventListener(
    "ritual-entered",
    async () => {
      try {
        let o = function () {
            let g = Math.min(sanctuary.clientWidth, sanctuary.clientHeight * s);
            n.setSize(g, g / s);
            r();
          },
          d = function (g) {
            h = Math.max(-l, Math.min(l, g));
            t.quaternion.copy(a);
            t.rotateOnWorldAxis(c, h);
            r();
          },
          { scene: i, cameras: e } = await loadRitualRoom(new GLTFLoader()),
          t = e[0];
        if (!t?.isPerspectiveCamera)
          throw new Error("The room has no perspective camera.");
        let n = new WebGLRenderer({ canvas: roomCanvas, antialias: !0 });
        n.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        n.toneMapping = LinearToneMapping;
        i.traverse((g) => {
          g.isPointLight &&
            (g.intensity *= g.name === "Point" ? 0.00125 : 57e-5);
        });
        let s = t.aspect,
          r = () => n.render(i, t),
          a = t.quaternion.clone(),
          c = new Vector3(0, 1, 0),
          l = Math.PI / 10,
          h = 0,
          u;
        roomCanvas.addEventListener("pointerdown", (g) => {
          !g.isPrimary ||
            g.button !== 0 ||
            ((u = {
              id: g.pointerId,
              x: g.clientX,
              y: g.clientY,
              angle: h,
              moved: !1,
            }),
            roomCanvas.setPointerCapture(g.pointerId),
            sanctuary.focus({ preventScroll: !0 }));
        });
        roomCanvas.addEventListener("pointermove", (g) => {
          u?.id === g.pointerId &&
            ((u.moved ||= Math.hypot(g.clientX - u.x, g.clientY - u.y) > 7),
            u.moved &&
              d(u.angle + ((g.clientX - u.x) / roomCanvas.clientWidth) * 1.65));
        });
        roomCanvas.addEventListener("lostpointercapture", () => {
          u = void 0;
        });
        sanctuary.addEventListener("keydown", (g) => {
          let _ = Math.PI / 36;
          if (g.key === "ArrowLeft") d(h + _);
          else if (g.key === "ArrowRight") d(h - _);
          else if (g.key === "Home") d(0);
          else return;
          g.preventDefault();
        });
        let p = setupTelevision({
          scene: i,
          camera: t,
          canvas: roomCanvas,
          drawRoom: r,
          recenter: () => d(0),
        });
        roomCanvas.addEventListener("pointerup", (g) => {
          u?.id === g.pointerId && !u.moved && p(g);
        });
        o();
        new ResizeObserver(o).observe(sanctuary);
        roomStatus.hidden = !0;
        sanctuary.classList.add("room-ready");
      } catch (i) {
        roomStatus.textContent =
          "The room could not load. Refresh to try again.";
        console.warn("Room preview:", i);
      }
    },
    { once: !0 },
  );

  function drawSparkle(i, e, t, n) {
    let s = 9 + n * 18;
    i.save();
    i.translate(e, t);
    i.globalAlpha = n;
    let r = i.createRadialGradient(0, 0, 0, 0, 0, s);
    r.addColorStop(0, "rgba(214, 234, 223, .75)");
    r.addColorStop(0.28, "rgba(155, 126, 222, .3)");
    r.addColorStop(1, "rgba(155, 126, 222, 0)");
    i.fillStyle = r;
    i.fillRect(-s, -s, s * 2, s * 2);
    i.fillStyle = "#f1fff9";
    i.beginPath();
    i.moveTo(0, -s);
    i.lineTo(2, -2);
    i.lineTo(s * 0.68, 0);
    i.lineTo(2, 2);
    i.lineTo(0, s);
    i.lineTo(-2, 2);
    i.lineTo(-s * 0.68, 0);
    i.lineTo(-2, -2);
    i.closePath();
    i.fill();
    i.restore();
  }

  async function animateEntranceCross() {
    let i = Array.from(document.querySelectorAll(".cross-model"), (v) => ({
      canvas: v,
      context: v.getContext("2d"),
    })).filter(({ context: v }) => v);
    if (!i.length) return;
    let e = new WebGLRenderer({ alpha: !0, antialias: !0 });
    e.setSize(420, 480);
    e.toneMapping = ACESFilmicToneMapping;
    e.toneMappingExposure = 1.25;
    let t = new Scene(),
      n = new RoomEnvironment(),
      s = new PMREMGenerator(e);
    t.environment = s.fromScene(n, 0.04).texture;
    n.dispose();
    s.dispose();
    let r = entranceCrossBytes.buffer.slice(
        entranceCrossBytes.byteOffset,
        entranceCrossBytes.byteOffset + entranceCrossBytes.byteLength,
      ),
      { scene: o } = await new GLTFLoader().parseAsync(r, ""),
      a = new Box3().setFromObject(o),
      c = a.getSize(new Vector3()),
      l = new Group();
    l.add(o);
    o.position.sub(a.getCenter(new Vector3()));
    l.scale.setScalar(2 / Math.max(c.x, c.y, c.z));
    t.add(l);
    let h = new OrthographicCamera(-1.225, 1.225, 1.4, -1.4, 0.1, 20);
    h.position.set(0, 0, 5);
    let u = matchMedia("(prefers-reduced-motion: reduce)"),
      d = 8e3,
      p = [
        new Vector3(0, c.y * 0.46, c.z * 0.45),
        new Vector3(-c.x * 0.43, c.y * 0.05, c.z * 0.45),
        new Vector3(c.x * 0.43, c.y * 0.05, c.z * 0.45),
        new Vector3(-c.x * 0.08, -c.y * 0.36, c.z * 0.45),
        new Vector3(c.x * 0.07, c.y * 0.18, -c.z * 0.45),
      ],
      g = [
        [-0.28, -0.24],
        [0.21, -0.29],
        [0.32, -0.09],
        [-0.32, 0.02],
        [0.22, 0.21],
        [-0.23, 0.25],
        [0.12, 0.34],
        [-0.14, -0.35],
      ],
      _ = new Vector3(),
      m;
    function f(v) {
      let N = (v % d) / d;
      l.rotation.y = u.matches ? 0.22 : N * 2 * Math.PI;
      e.render(t, h);
      for (let { canvas: T, context: E } of i)
        (E.clearRect(0, 0, T.width, T.height),
          E.drawImage(e.domElement, 0, 0, T.width, T.height),
          u.matches ||
            (p.forEach((U, S) => {
              let M = (v + S * 1130) % 5200,
                R = Math.max(0, 1 - Math.abs(M - 500) / 500) ** 2;
              R < 0.01 ||
                (_.copy(U).applyMatrix4(l.matrixWorld).project(h),
                drawSparkle(
                  E,
                  ((_.x + 1) * T.width) / 2,
                  ((1 - _.y) * T.height) / 2,
                  R,
                ));
            }),
            g.forEach(([U, S], M) => {
              let R = (v + M * 720 + 340) % 5900,
                Y = Math.max(0, 1 - Math.abs(R - 640) / 640) ** 2;
              if (Y < 0.02) return;
              let k = Math.sin(v / 1700 + M) * 0.018;
              drawSparkle(
                E,
                (0.5 + U + k) * T.width,
                (0.5 + S - k) * T.height,
                Y * 0.6,
              );
            })),
          T.parentElement.classList.add("model-ready"));
    }
    function A(v) {
      f(v);
      m = requestAnimationFrame(A);
    }
    function w() {
      if ((cancelAnimationFrame(m), document.hidden || u.matches)) {
        f(0);
        return;
      }
      m = requestAnimationFrame(A);
    }
    e.domElement.addEventListener("webglcontextlost", () => {
      cancelAnimationFrame(m);
      for (let { canvas: v } of i)
        v.parentElement.classList.remove("model-ready");
    });
    u.addEventListener("change", w);
    document.addEventListener("visibilitychange", w);
    w();
  }

  animateEntranceCross().catch((i) =>
    console.warn("The cross is displayed with its fallback.", i),
  );
})();
