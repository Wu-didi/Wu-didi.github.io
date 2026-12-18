(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const unit = value => Math.max(0, Math.min(1, value));
  const strideDuration = 420;
  const footContact = .36;

  function attachPlayback(figure, button, label, start, stop) {
    let visible = false;
    let playing = false;
    let manual = null;

    function setPlaying(next) {
      if (next === playing) return;
      playing = next;
      button.textContent = (playing ? 'Pause ' : 'Play ') + label;
      if (playing) start(); else stop();
    }

    function sync() {
      setPlaying(visible && !document.hidden && (manual ?? !reducedMotion.matches));
    }

    if ('IntersectionObserver' in window) {
      const threshold = 0.4;
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= threshold;
        sync();
      }, { threshold }).observe(figure);
    }
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', sync);
    button.addEventListener('click', () => {
      manual = !playing;
      setPlaying(manual);
    });
  }

  function addSvg(parent, tag, attributes) {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    parent.appendChild(shape);
    return shape;
  }

  function createSignal(overlay, kind) {
    const group = addSvg(overlay, 'g', { class: 'flow-signal signal-' + kind, opacity: 0 });
    const trail = addSvg(group, 'line', { class: 'flow-trail' });
    const head = addSvg(group, 'circle', { class: 'flow-head', r: 7 });
    return { group, trail, head };
  }

  function moveSignal(signal, [x1, y1, x2, y2], progress) {
    const front = unit(progress);
    const back = unit(progress - .17);
    const x = x1 + (x2 - x1) * front;
    const y = y1 + (y2 - y1) * front;
    signal.trail.setAttribute('x1', x1 + (x2 - x1) * back);
    signal.trail.setAttribute('y1', y1 + (y2 - y1) * back);
    signal.trail.setAttribute('x2', x);
    signal.trail.setAttribute('y2', y);
    signal.head.setAttribute('cx', x);
    signal.head.setAttribute('cy', y);
    signal.group.setAttribute('opacity', unit(Math.min(front, 1 - front) * 8));
  }

  function relayHead(defs, role, width, outline) {
    const id = 'relay-head-' + role;
    const clip = addSvg(defs, 'clipPath', { id });
    addSvg(clip, 'path', { d: outline, transform: 'scale(.5)' });
    return {
      href: 'assets/relay-parallel-' + role + '.webp',
      width,
      height: 107,
      'clip-path': 'url(#' + id + ')'
    };
  }

  function relayLimb(parent, kind) {
    const outline = addSvg(parent, 'path', { class: 'relay-limb-outline relay-' + kind });
    const skin = addSvg(parent, 'path', { class: 'relay-limb-skin relay-' + kind });
    return (start, bend, end) => {
      const path = `M${start.join(' ')} L${bend.join(' ')} ${end.join(' ')}`;
      outline.setAttribute('d', path);
      skin.setAttribute('d', path);
    };
  }

  function relayLeg(parent, hip, offset, contactTravel) {
    const limb = relayLimb(parent, 'leg');
    const shoe = addSvg(parent, 'path', {
      d: 'M-5 -4 Q-5 -6 -1 -6 H3 L7 -3 Q11 -3 11 1 Q11 4 7 4 H-3 Q-7 4 -7 1 Z',
      class: 'relay-shoe'
    });

    return ({ phase, lift, flight, effort }) => {
      const footPhase = (phase + offset) % 1;
      let reach = contactTravel * (.5 - footPhase / footContact);
      let height = 0;
      let angle = 0;
      if (footPhase >= footContact) {
        const swing = (footPhase - footContact) / (1 - footContact);
        const arc = Math.sin(Math.PI * swing);
        const sweep = Math.sin(2 * Math.PI * swing);
        reach = contactTravel * (swing - .5) - 24 * sweep;
        height = 19 * arc + 9 * Math.max(0, sweep) + flight * .65;
        angle = 37 * sweep + 8 * arc;
      }

      const dx = reach * effort;
      const dy = Math.max(3, 98 + lift - height * effort - hip[1]);
      const length = Math.hypot(dx, dy);
      // Bend the knee forward as the heel tucks up during the swing.
      const bend = Math.sqrt(Math.max(0, 16 ** 2 - length ** 2 / 4)) * effort;
      const knee = [hip[0] + dx / 2 + bend * dy / length, hip[1] + dy / 2 - bend * dx / length];
      const ankle = [hip[0] + dx, hip[1] + dy];
      limb(hip, knee, ankle);
      shoe.setAttribute('transform', `translate(${ankle[0]} ${ankle[1] + 3}) rotate(${angle * effort})`);
    };
  }

  function relayRunner(layer, head, grip, role, track) {
    const runner = addSvg(layer, 'g', { class: 'relay-runner relay-' + role });
    const shadow = addSvg(runner, 'ellipse', { cx: 58, cy: 105, rx: 35, ry: 4, class: 'relay-shadow' });
    const body = addSvg(runner, 'g', {});
    // Match the backward sweep of a planted foot to the runner's travel along the lane.
    const contactTravel = track ? track.distance / track.duration * strideDuration * footContact : 0;
    const backLeg = relayLeg(body, [51, 75], .5, contactTravel);
    const frontLeg = relayLeg(body, [64, 76], 0, contactTravel);
    const torso = addSvg(body, 'g', {});
    const backArm = relayLimb(torso, 'arm');
    const backHand = addSvg(torso, 'circle', { r: 4.3, class: 'relay-hand' });
    addSvg(torso, 'path', {
      d: 'M48 47 Q58 50 74 51 L78 57 L72 78 Q61 85 42 78 L44 62 Z',
      class: 'relay-jersey'
    });
    const label = addSvg(torso, 'text', { x: 60, y: 69, class: 'relay-jersey-label' });
    label.textContent = role.toUpperCase();
    const frontArm = relayLimb(torso, 'arm');
    const frontHand = addSvg(torso, 'circle', { r: 4.7, class: 'relay-hand' });
    addSvg(torso, 'image', head);

    const hipX = 60;
    const hipY = 77;
    function pose(x, y, phase, effort) {
      const step = phase % .5;
      // Each leg releases before the other lands, leaving a flight phase on every step.
      const flight = 10 * Math.sin(Math.PI * unit((step - footContact) / (.5 - footContact)));
      const dip = 4 * Math.sin(Math.PI * unit(step / footContact));
      const lift = (4 - dip + flight) * effort;
      const lean = 12 * effort;
      const swing = Math.cos(2 * Math.PI * phase) * effort;
      const hand = [grip[0] - 17 * swing, grip[1] + 9 * swing];
      const angle = lean * Math.PI / 180;
      const dx = hand[0] - hipX;
      const dy = hand[1] - hipY;
      const baton = [
        x + hipX + dx * Math.cos(angle) - dy * Math.sin(angle),
        y + hipY + dx * Math.sin(angle) + dy * Math.cos(angle) - lift
      ];
      return { x, y, phase, effort, flight, lift, lean, swing, hand, baton };
    }

    function runningPose(elapsed) {
      const { x, y, distance, duration } = track;
      const progress = unit(elapsed / duration);
      const effort = unit(Math.min(elapsed, duration - elapsed) / 110);
      return pose(x + distance * progress, y, (progress * duration / strideDuration) % 1, effort);
    }

    function draw(state) {
      const { x, y, lift, lean, swing, hand, baton, effort, flight } = state;
      runner.setAttribute('transform', `translate(${x} ${y})`);
      shadow.setAttribute('rx', 35 - .8 * flight * effort);
      body.setAttribute('transform', `translate(0 ${-lift})`);
      torso.setAttribute('transform', `rotate(${lean} ${hipX} ${hipY})`);
      backLeg(state);
      frontLeg(state);
      const otherHand = [37 + 22 * swing, 71 - 12 * swing];
      backArm([49, 56], [35 + 11 * swing, 64], otherHand);
      backHand.setAttribute('cx', otherHand[0]);
      backHand.setAttribute('cy', otherHand[1]);
      frontArm([72, 57], [82 - 14 * swing, 67 + 4 * swing], hand);
      frontHand.setAttribute('cx', hand[0]);
      frontHand.setAttribute('cy', hand[1]);
      return baton;
    }

    return {
      runner,
      stand: (x, y) => draw(pose(x, y, 0, 0)),
      run: elapsed => draw(runningPose(elapsed)),
      gripAt: elapsed => runningPose(elapsed).baton
    };
  }

  function relayBaton(layer) {
    const group = addSvg(layer, 'g', { opacity: 0 });
    addSvg(group, 'rect', { x: -20, y: -5, width: 40, height: 10, rx: 5, class: 'relay-baton' });
    const current = addSvg(group, 'rect', { x: -18, y: -3, width: 36, height: 6, rx: 3, class: 'relay-current' });
    return (point, fraction, angle = -54, opacity = 1) => {
      group.setAttribute('transform', `translate(${point[0]} ${point[1]}) rotate(${angle})`);
      group.setAttribute('opacity', opacity);
      current.setAttribute('width', fraction * 36);
    };
  }

  function relayTransfer(layer, d) {
    const route = addSvg(layer, 'path', { d, fill: 'none', stroke: 'none' });
    let length;
    return progress => {
      length ??= route.getTotalLength();
      const point = route.getPointAtLength(progress * length);
      const next = route.getPointAtLength(Math.min(length, progress * length + 1));
      return { point: [point.x, point.y], angle: Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI };
    };
  }

  function createRelay(overlay, encoding, handoff, denoising) {
    const layer = addSvg(overlay, 'g', { visibility: 'hidden' });
    const background = 'assets/motivation-relay.webp';
    addSvg(layer, 'image', { href: background, width: 1747, height: 871 });
    const defs = addSvg(layer, 'defs', {});
    const vlm = relayHead(defs, 'vlm', 107.5,
      'M109 0H193L211 47L201 79Q185 110 149 108Q124 109 100 99Q73 84 73 58Q74 27 90 13Z');
    const ae = relayHead(defs, 'ae', 110.5,
      'M98 0H179L198 40L191 78Q180 103 151 110Q120 115 90 102Q64 83 66 54Q67 31 80 13Z');
    const aeGrip = [100, 56];
    const serialVlm = relayRunner(layer, vlm, [105, 51.5], 'vlm', { x: 175, y: 189.5, distance: 307, duration: encoding });
    const waitingAe = relayRunner(layer, ae, aeGrip, 'ae');
    const serialAe = relayRunner(layer, ae, aeGrip, 'ae', { x: 94.5, y: 507.5, distance: 480.5, duration: denoising });
    const parallelVlm = relayRunner(layer, vlm, [101, 56], 'vlm', { x: 935, y: 244.5, distance: 210, duration: encoding });
    const parallelTrack = { x: 968, y: 475.5, distance: 512, duration: denoising };
    const parallelAe = relayRunner(layer, ae, aeGrip, 'ae', parallelTrack);
    const flightTime = 690;
    const serialStart = encoding + handoff;
    const serialRelay = relayTransfer(layer, 'M587 241 Q686 243 752 311 Q767 369 740 422 Q491 432 210 398.5');
    const holdSerial = relayBaton(layer);
    const holdParallel = relayBaton(layer);
    const arrivals = [1296, 1412, 1527].map(x => {
      const arrival = denoising * (x - parallelTrack.x - aeGrip[0]) / parallelTrack.distance;
      const departure = arrival - 560;
      const [startX, startY] = parallelVlm.gripAt(departure);
      const [endX, endY] = parallelAe.gripAt(arrival);
      return {
        departure, arrival, baton: relayBaton(layer),
        travel: relayTransfer(layer, `M${startX} ${startY} Q${startX + 28} 362 ${x - 45} 363 Q${x} 365 ${endX} ${endY}`)
      };
    });
    let ready = false;
    Promise.all([background, vlm.href, ae.href].map(url => {
      const image = new Image();
      image.src = url;
      return image.decode();
    })).then(() => {
      ready = true;
      render(0);
    }, () => {});

    function render(elapsed) {
      if (!ready) return;
      layer.removeAttribute('visibility');
      const receiving = unit((elapsed - encoding - flightTime) / (handoff - flightTime));
      const waiting = elapsed < serialStart;
      const vlmHand = serialVlm.run(elapsed);
      const waitingHand = waitingAe.stand(110 - 15.5 * receiving, 342.5 + 165 * receiving);
      const leftHand = serialAe.run(elapsed - serialStart);
      const rightHand = parallelAe.run(elapsed);
      parallelVlm.run(elapsed);
      waitingAe.runner.setAttribute('opacity', waiting ? 1 : 0);
      serialAe.runner.setAttribute('opacity', waiting ? 0 : 1);

      const passed = unit((elapsed - encoding) / flightTime);
      const handoffPose = serialRelay(passed);
      if (elapsed < encoding) holdSerial(vlmHand, 1);
      else if (passed < 1) holdSerial(handoffPose.point, 1, handoffPose.angle);
      else holdSerial(waiting ? waitingHand : leftHand, 1);

      let current = 0;
      for (const { departure, arrival, baton, travel } of arrivals) {
        const progress = unit((elapsed - departure) / (arrival - departure));
        const { point, angle } = travel(progress);
        baton(point, 1, angle, unit(Math.min(progress, 1 - progress) * 10));
        if (elapsed >= arrival) current++;
      }
      holdParallel(rightHand, current / arrivals.length);
    }
    return render;
  }

  function initializeTimeline() {
    const figure = document.getElementById('inference-timeline');
    if (!figure) return;

    const overlay = figure.querySelector('.method-overlay');
    const controls = figure.querySelector('.timeline-controls');
    const button = document.getElementById('timeline-play');
    const serialPhase = document.getElementById('timeline-serial-phase');
    const pipekvPhase = document.getElementById('timeline-pipekv-phase');
    // The four bars use the original Figure 1 geometry. Playback pace is illustrative.
    const encoding = 2320;
    const handoff = 930;
    const denoising = 2510;
    const serialStart = encoding + handoff;
    const serialEnd = serialStart + denoising;
    const cycle = serialEnd + 1100;
    const animateRelay = createRelay(overlay, encoding, handoff, denoising);
    const bars = [
      { x: 96, y: 759, width: 332, height: 58, start: 0, duration: encoding, kind: 'encoding' },
      { x: 439, y: 759, width: 335, height: 58, start: serialStart, duration: denoising, kind: 'denoising' },
      { x: 936, y: 748, width: 672, height: 36, start: 0, duration: encoding, kind: 'encoding' },
      { x: 936, y: 786, width: 740, height: 36, start: 0, duration: denoising, kind: 'denoising' }
    ].map(bar => ({
      ...bar,
      fill: addSvg(overlay, 'rect', {
        x: bar.x + 1, y: bar.y + 1, width: 0, height: bar.height - 2, rx: 10,
        class: 'timeline-progress timeline-' + bar.kind
      })
    }));
    const wait = addSvg(overlay, 'rect', {
      x: 216, y: 327, width: 298, height: 84, rx: 32, opacity: 0, class: 'timeline-wait'
    });
    const outputs = [
      addSvg(overlay, 'rect', { x: 692, y: 556, width: 126, height: 45, rx: 13, class: 'timeline-output', opacity: 0 }),
      addSvg(overlay, 'rect', { x: 1591, y: 524, width: 126, height: 45, rx: 13, class: 'timeline-output', opacity: 0 })
    ];

    let elapsed = 0;
    let previousFrame = null;
    let frame;

    function tick(now) {
      if (previousFrame !== null) elapsed = (elapsed + now - previousFrame) % cycle;
      previousFrame = now;

      animateRelay(elapsed);
      for (const bar of bars) {
        const fraction = unit((elapsed - bar.start) / bar.duration);
        bar.fill.setAttribute('width', (bar.width - 2) * fraction);
      }
      wait.setAttribute('opacity', .88 * Math.sin(Math.PI * unit(elapsed / encoding)));
      outputs[0].setAttribute('opacity', unit((elapsed - serialEnd) / 320));
      outputs[1].setAttribute('opacity', unit((elapsed - denoising) / 320));
      const serial = elapsed < encoding ? 'VLM runs, AE waits'
        : elapsed < serialStart ? 'Passing current KV'
        : elapsed < serialEnd ? 'AE runs' : 'Actions ready';
      const pipekv = elapsed < encoding ? 'VLM and AE run together' : elapsed < denoising ? 'AE runs' : 'Actions ready';
      if (serialPhase.textContent !== serial) serialPhase.textContent = serial;
      if (pipekvPhase.textContent !== pipekv) pipekvPhase.textContent = pipekv;
      frame = requestAnimationFrame(tick);
    }

    attachPlayback(figure, button, 'timeline', () => {
      frame = requestAnimationFrame(tick);
    }, () => {
      cancelAnimationFrame(frame);
      previousFrame = null;
    });
    overlay.removeAttribute('hidden');
    controls.removeAttribute('hidden');
  }

  function initializeRefresh() {
    const figure = document.getElementById('method-figure');
    if (!figure) return;

    const overlay = figure.querySelector('.method-overlay');
    const controls = figure.querySelector('.method-controls');
    const button = document.getElementById('method-play');
    const currentCount = document.getElementById('method-current-count');
    const historyCount = document.getElementById('method-history-count');
    const layerCount = 18;
    const stepCount = 10;

    // Coordinates are from Fig2_final.pptx at 96 dpi.
    const stages = [
      { step: 1, cacheX: 489.08, refreshX: 475.08, expertX: 497.08, vlmLink: 542, denoiseLink: 535 },
      { step: 4, cacheX: 718.08, refreshX: 704.08, expertX: 710.08, vlmLink: 772, denoiseLink: 764 },
      { step: 7, cacheX: 947.08, refreshX: 933.08, expertX: 922.08, vlmLink: 1001, denoiseLink: 993 },
      { step: 10, cacheX: 1185.08, refreshX: 1171.08, expertX: 1136.08, vlmLink: 1239, denoiseLink: 1230 }
    ];

    function stepLabel(x, y, width, height) {
      const group = addSvg(overlay, 'g', { class: 'method-step-label' });
      addSvg(group, 'rect', { x: x + 1, y: y + 1, width: width - 2, height: height - 2, rx: 17 });
      const text = addSvg(group, 'text', { x: x + width / 2, y: y + height / 2 + 2 });
      return { group, text };
    }

    const encoderSlots = Array.from({ length: layerCount }, (_, layer) => addSvg(overlay, 'rect', {
      x: 487.08 + layer * 45 + (layer >= 16 ? 1.57 : 0), y: 214.15,
      width: 34, height: 18, rx: 9, class: 'method-encoder-slot'
    }));

    const stageViews = stages.map(stage => {
      const layers = Array.from({ length: layerCount }, (_, layer) => {
        const row = addSvg(overlay, 'g', { class: 'method-cache-row' });
        for (const x of [stage.cacheX, stage.cacheX + 52]) {
          addSvg(row, 'rect', { x, y: 448.15 + layer * 5.6, width: 36, height: 5.6 });
        }
        return row;
      });
      const outline = addSvg(overlay, 'rect', {
        x: stage.cacheX - 12, y: 415, width: 112, height: 144, rx: 12,
        class: 'method-step-outline'
      });
      return {
        layers, outline,
        refresh: stepLabel(stage.refreshX, 370.15, 120, 39),
        expert: stepLabel(stage.expertX, 674.15, 132, 40)
      };
    });

    const actionChunk = addSvg(overlay, 'rect', {
      x: 1368.08, y: 640.15, width: 257, height: 137, rx: 20, class: 'method-action-outline'
    });
    const observation = createSignal(overlay, 'encoding');
    const instruction = createSignal(overlay, 'encoding');
    const currentKV = createSignal(overlay, 'encoding');
    const cacheToExpert = createSignal(overlay, 'history');
    const output = createSignal(overlay, 'denoising');

    let step = 1;
    let stepElapsed = 0;
    let previousFrame = null;
    let frame;

    function stageIndex() {
      return stages.findIndex(stage => step <= stage.step);
    }

    function render() {
      const current = 2 * (step - 1);
      const historical = layerCount - current;
      const active = stageIndex();

      currentCount.textContent = current;
      historyCount.textContent = historical;

      encoderSlots.forEach((slot, layer) => slot.classList.toggle('is-current', layer < current));
      stageViews.forEach((view, index) => {
        const selected = index === active;
        const sampleStep = selected ? step : stages[index].step;
        for (const label of [view.refresh, view.expert]) {
          label.group.classList.toggle('is-active', selected);
          label.text.textContent = 'Step ' + sampleStep;
        }
        view.outline.classList.toggle('is-active', selected);
        view.layers.forEach((row, layer) => row.classList.toggle('is-current', layer < 2 * (sampleStep - 1)));
      });
      actionChunk.classList.toggle('is-active', step === stepCount);
    }

    function renderSignals(phase) {
      const { vlmLink, denoiseLink } = stages[stageIndex()];
      moveSignal(observation, [192, 164, 462, 164], step === 1 ? phase * 2.4 : 0);
      moveSignal(instruction, [409, 239, 462, 239], step === 1 ? phase * 2.4 - .38 : 0);
      moveSignal(currentKV, [vlmLink, 251, vlmLink, 297], step > 1 ? phase * 2.1 : 0);
      moveSignal(cacheToExpert, [denoiseLink, 577, denoiseLink, 638], phase * 2.5 - .92);
      moveSignal(output, [1326, 710, 1371, 710], step === stepCount ? phase * 3 - 1.55 : 0);
    }

    function tick(now) {
      if (previousFrame !== null) stepElapsed += now - previousFrame;
      previousFrame = now;
      const duration = step === stepCount ? 1500 : 940;
      if (stepElapsed >= duration) {
        stepElapsed = 0;
        step = step % stepCount + 1;
        render();
      }
      renderSignals(stepElapsed / (step === stepCount ? 1500 : 940));
      frame = requestAnimationFrame(tick);
    }

    attachPlayback(figure, button, 'KV refresh', () => {
      frame = requestAnimationFrame(tick);
    }, () => {
      cancelAnimationFrame(frame);
      previousFrame = null;
    });

    render();
    overlay.removeAttribute('hidden');
    controls.removeAttribute('hidden');
  }

  function latencyMotion(overlay) {
    // Cover the existing bars and lift the covers at a shared rate in plot units.
    const baseline = 128.32;
    const bars = [[53.58, 52.23], [90.56, 73.45], [157.53, 58.02], [194.51, 76.71]];
    const covers = bars.map(([x, y]) => addSvg(overlay, 'rect', {
      x, y, width: 16.49, height: baseline - y, class: 'latency-cover'
    }));
    return progress => {
      const edge = baseline - 78 * unit(progress / .78);
      covers.forEach((cover, index) => cover.setAttribute('height', Math.max(0, edge - bars[index][1])));
    };
  }

  function robustnessMotion(overlay) {
    // Axis vertices measured on the existing radar plot, starting at Camera.
    const methods = [
      { color: '#548d64', points: [[360, 185], [498, 227], [550, 380], [452, 528], [268, 528], [169, 380], [214, 219]] },
      { color: '#c61e25', points: [[360, 210], [490, 233], [546, 378], [450, 524], [269, 524], [178, 377], [219, 222]] }
    ].map(method => ({
      ...method,
      trace: addSvg(overlay, 'polyline', { class: 'radar-trace', stroke: method.color }),
      marker: addSvg(overlay, 'circle', { class: 'radar-point', r: 10, fill: method.color })
    }));
    const gap = addSvg(overlay, 'line', { class: 'radar-gap' });
    return progress => {
      const distance = unit(progress / .86) * 7;
      const index = Math.min(6, Math.floor(distance));
      const fraction = distance - index;
      const ends = methods.map(({ points, trace, marker }) => {
        const [x, y] = points[index];
        const [nextX, nextY] = points[(index + 1) % points.length];
        const point = [x + (nextX - x) * fraction, y + (nextY - y) * fraction];
        trace.setAttribute('points', [...points.slice(0, index + 1), point].map(pair => pair.join(',')).join(' '));
        marker.setAttribute('cx', point[0]);
        marker.setAttribute('cy', point[1]);
        return point;
      });
      gap.setAttribute('x1', ends[0][0]);
      gap.setAttribute('y1', ends[0][1]);
      gap.setAttribute('x2', ends[1][0]);
      gap.setAttribute('y2', ends[1][1]);
    };
  }

  function similarityMotion(overlay) {
    const layers = [
      { x: 243, key: [295, 210], value: [402, 265] },
      { x: 524, key: [575, 246], value: [682, 351] },
      { x: 804, key: [856, 299], value: [962, 314] }
    ];
    const focus = addSvg(overlay, 'rect', { y: 86, width: 211, height: 480, rx: 14, class: 'similarity-focus' });
    const key = addSvg(overlay, 'circle', { class: 'similarity-point', stroke: '#236781' });
    const value = addSvg(overlay, 'circle', { class: 'similarity-point', stroke: '#b57538' });
    return progress => {
      const position = Math.min(2.999, progress * 3);
      const phase = position % 1;
      const layer = layers[Math.floor(position)];
      focus.setAttribute('x', layer.x);
      focus.setAttribute('opacity', Math.sin(Math.PI * phase));
      for (const [marker, point] of [[key, layer.key], [value, layer.value]]) {
        marker.setAttribute('cx', point[0]);
        marker.setAttribute('cy', point[1]);
        marker.setAttribute('r', 19 - 8 * phase);
        marker.setAttribute('opacity', Math.sin(Math.PI * phase));
      }
    };
  }

  function initializeResults() {
    if (!('IntersectionObserver' in window)) return;
    const motions = {
      latency: { viewBox: '0 0 236.23992 169.2', duration: 3100, setup: latencyMotion },
      robustness: { viewBox: '0 0 721 660', duration: 4380, setup: robustnessMotion },
      similarity: { viewBox: '0 0 1080 659', duration: 4100, setup: similarityMotion }
    };
    const results = new Map();
    const threshold = .48;

    function sync(result) {
      cancelAnimationFrame(result.frame);
      result.overlay.setAttribute('hidden', '');
      if (!result.visible || document.hidden || reducedMotion.matches || !result.image.naturalWidth) return;

      let started;
      function tick(now) {
        started ??= now;
        const progress = unit((now - started) / result.duration);
        result.draw(progress);
        if (progress < 1) result.frame = requestAnimationFrame(tick);
        else result.overlay.setAttribute('hidden', '');
      }
      result.draw(0);
      result.overlay.removeAttribute('hidden');
      result.frame = requestAnimationFrame(tick);
    }

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const result = results.get(entry.target);
        const visible = entry.isIntersecting && entry.intersectionRatio >= threshold;
        if (visible === result.visible) continue;
        result.visible = visible;
        sync(result);
      }
    }, { threshold });

    document.querySelectorAll('[data-result-animation]').forEach(figure => {
      const { viewBox, duration, setup } = motions[figure.dataset.resultAnimation];
      const canvas = figure.querySelector('.result-canvas');
      const image = canvas.querySelector('img');
      const overlay = addSvg(canvas, 'svg', {
        viewBox, class: 'result-overlay', 'aria-hidden': 'true', hidden: ''
      });
      const result = { image, overlay, duration, draw: setup(overlay), visible: false };
      results.set(figure, result);
      observer.observe(figure);
      image.addEventListener('load', () => sync(result));
    });
    document.addEventListener('visibilitychange', () => results.forEach(sync));
    reducedMotion.addEventListener('change', () => results.forEach(sync));
  }

  initializeTimeline();
  initializeRefresh();
  initializeResults();
})();
