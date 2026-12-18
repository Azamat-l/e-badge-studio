"use strict";

(() => {
  const id = name => document.getElementById(name);
  const dialog = id("studio"), orbit = id("orbit"), toggle = id("model-toggle");
  const expand = id("badge-view"), stage = expand.closest(".stage");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const screen = id("screen"), media = id("media-compressed");
  const vertex = `
    attribute vec3 position, normal;
    uniform mat4 rotation;
    uniform float opening;
    uniform vec2 scale;
    varying vec3 p, n;
    void main() {
      p = position * .001;
      float c = cos(opening), s = sin(opening);
      mat3 hinge = mat3(1.,0.,0., 0.,c,s, 0.,-s,c);
      vec3 pivot = vec3(0.,12.65,-10.3);
      p = pivot + hinge * (p-pivot);
      n = mat3(rotation) * hinge * normal;
      vec3 v = mat3(rotation) * p;
      gl_Position = vec4(v.xy * scale, -v.z / 60., 1. - v.z / 310.);
    }`;
  const fragment = `
    precision highp float;
    varying vec3 p,n;
    uniform int part;
    uniform vec3 finish;
    uniform bool metallic;
    uniform sampler2D display, ink;
    void main() {
      vec3 N = normalize(n);
      vec3 R = reflect(vec3(0.,0.,-1.),N);
      float key = max(dot(N,normalize(vec3(-.6,.8,.65))),0.);
      float edge = pow(1.-abs(N.z),3.);
      float strip = pow(max(0.,dot(R,normalize(vec3(-.85,.6,.35)))),12.);
      float fillLight = max(0.,dot(N,normalize(vec3(.75,.55,-.4))));
      vec3 color = finish * (.71 + .48*key + .24*fillLight)
                 + .05*key + .11*strip + .1*edge;
      if (metallic) {
        float band = dot(R,normalize(vec3(.48,.79,.24)));
        float light = .12*smoothstep(-.4,.15,band) + .28*exp(-55.*pow(abs(band-.57),2.));
        float sheen = .14*exp(-110.*pow(abs(band+.67),2.));
        color = finish*(.68+.21*key+.18*fillLight+.12*N.y+light)
                + vec3(.99,.98,1.)*(sheen+.16*strip+.09*edge);
      }
      if (part==1) {
        float r = length(p.xy);
        color = r < 22.86 ? texture2D(display,vec2(p.x,-p.y)/45.72+.5).rgb : vec3(.024,.029,.042);
        color += (.095*strip + .09*edge + .012*smoothstep(-7.,28.,p.y-p.x)) * vec3(.85,.91,1.);
      } else if (part==2) {
        float env = sin(5.*R.y + 1.8*R.x);
        color = vec3(1.,.98,.94)*(.18+.59*smoothstep(-.7,.6,env)+.18*R.y+.5*strip+.28*edge);
      } else if (part==3) {
        color = vec3(.022,.032,.05) + .09*key;
      } else if (part==5) {
        color = vec3(.09,.11,.14)+.18*key+.35*strip;
      } else if (part==6) {
        if (dot(p.xy,vec2(-.62932,-.77715)) > 24.05 && length(max(abs(vec2(dot(p.xy,vec2(.77715,-.62932)),p.z+.35))-vec2(3.61,.96),0.))<.9) color *= .12;
        if (p.z < -4.78) {
          float shadow = length(vec2(max(abs(p.x)-7.35,0.),p.y-12.));
          color *= 1.-.49*exp(-shadow*.61);
          float wire = abs(p.y-2.85+.069*p.x);
          color *= 1.-.24*exp(-wire*wire*.86)*(1.-smoothstep(16.,19.,abs(p.x-1.6)));
          float loop = abs(length((p.xy-vec2(17.,6.6))*vec2(1.,.87))-3.55);
          color *= 1.-.24*exp(-loop*loop*.9);
        }
        if (p.x < -26.9) color *= .66+.34*smoothstep(.57,.98,length(max(abs(p.yz)-vec2(7.57,.8),0.)));
        if (p.y>20.36 && length(max(abs(vec2(p.x,p.z+.1))-vec2(5.01,1.02),0.))<.86) color *= .48;
        if (p.z< -1.96 && length(max(abs(vec2(p.x,p.y-22.))-vec2(4.54,.84),0.))<.78) color *= .69;
      } else if (part==7) {
        float keyY = metallic ? dot(p.xy,vec2(.6018,.7986)) : p.y;
        float keyInk = texture2D(ink,vec2(.5-keyY/48.,.025+p.z/48.)).a;
        color *= 1.03 - .25*keyInk - .22*smoothstep(1.18,1.39,abs(p.z));
      } else if (part==8) {
        if (p.z < -5.42) {
          vec2 offset = abs(p.xy)-vec2(4.);
          float d = length(max(offset,0.))-12.;
          color *= 1.-.32*exp(-abs(d)*.8);
        }
        if (length(max(abs(p.xy-vec2(0.,22.4))-vec2(5.5,.25),0.))<1.51 && p.z < -.9) color *= .69;
        if (p.y>21.5 && length(max(abs(vec2(p.x,p.z+.5))-vec2(3.8,.85),0.))<.91) color *= .52;
        if (dot(p.xy,vec2(-.656,-.755))>24. && length(max(abs(vec2(dot(p.xy,vec2(.755,-.656)),p.z))-vec2(3.15,.55),0.))<1.36) color *= .17;
        if (p.x < -15.) {
          float upper = abs(dot(p.xy,vec2(.6018,.7986)));
          float button = min(max(abs(p.y)-6.4,0.),max(upper-5.85,0.));
          color *= .49+.51*smoothstep(.92,1.22,length(vec2(button,max(abs(p.z)-.71,0.))));
        }
      } else if (part==10) {
        color *= .52;
      } else if (part==11) {
        color *= 1.-.32*texture2D(ink,vec2(.5-p.y/48.,.105+p.z/48.)).a;
      }
      gl_FragColor = vec4(color,1.);
    }`;

  function artwork(back) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = back ? 1024 : 360;
    const c = canvas.getContext("2d");
    if (!back) {
      c.fillRect(0,0,360,360);
      c.fillStyle = "#ee424d";
      [2,4,6,7,7,7,6,5,4,3,2,1].forEach((w,i) => {
        for (const dir of [-1,1]) {
          const x = i < 3 ? 3.8 : w/2;
          c.fillRect(180+(dir*x-w/2)*15, 91+i*15, w*15, 15);
        }
      });
      return canvas;
    }
    c.scale(1024/48,1024/48);
    c.translate(24,24);
    c.textAlign = "center";
    c.font = "bold 1.6px Arial";
    c.fillText("OK",5,-22.24);
    c.lineWidth=.14;
    c.stroke(new Path2D("M-5.45 -23.23L-4.45 -22.38L-5 -21.96V-23.64L-4.45 -23.23L-5.45 -22.38"));
    if (BadgePalette.current.metallic) {
      c.stroke(new Path2D("M-5 -19H5 M-4 -20L-5 -19L-4 -18 M4 -20L5 -19L4 -18"));
    }
    return canvas;
  }

  function renderer(gl,mesh,isNikko) {
    const canvas = gl.canvas;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const uniform = key => gl.getUniformLocation(program,key);
    gl.uniform1i(uniform("metallic"),isNikko ? 1 : 0);
    const opening = uniform("opening"), finish = uniform("finish");
    function buffer(target, data) {
      gl.bindBuffer(target,gl.createBuffer());
      gl.bufferData(target,Uint8Array.from(atob(data),s=>s.charCodeAt(0)),gl.STATIC_DRAW);
    }
    buffer(gl.ARRAY_BUFFER,mesh.vertices);
    buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);
    for (const [attr,offset] of [["position",0],["normal",6]]) {
      const loc = gl.getAttribLocation(program,attr);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,3,gl.SHORT,!!offset,12,offset);
    }
    function upload(source) {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    }
    for (const [name,slot] of [["ink",1],["display",0]]) {
      gl.activeTexture(gl.TEXTURE0+slot);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.uniform1i(uniform(name),slot);
      for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      if (slot) {
        upload(artwork(true));
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      }
    }
    const parts = {glass:1,pin:2,clasp:2,tongue:5,usb:3,rim:5,shellBody:6,keys:7,body:8,magnet:9,groove:10,arrows:11,pivot:2};
    const scale = uniform("scale"), rotation = uniform("rotation"), part = uniform("part");
    return {
      upload,
      isNikko,
      lost: () => gl.isContextLost(),
      dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
      draw(matrix,zoom) {
        const w = orbit.clientWidth, h = orbit.clientHeight;
        const ratio = Math.min(devicePixelRatio,2,2048/Math.max(w,h));
        const width = Math.round(w*ratio), height = Math.round(h*ratio);
        if (canvas.width!==width || canvas.height!==height) {
          canvas.width=width;
          canvas.height=height;
          gl.viewport(0,0,width,height);
        }
        const size = Math.min(w*.85,h*.69)*zoom/28.5;
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(scale,size/w,size/h);
        gl.uniformMatrix4fv(rotation,false,matrix.toFloat32Array());
        gl.uniform3fv(finish,BadgePalette.current.rgb);
        for (const [name,start,count] of mesh.parts) {
          gl.uniform1f(opening,name==="stand" ? standAngle : 0);
          gl.uniform1i(part,parts[name] || 0);
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,start*2);
        }
      }
    };
  }

  let scene, frame, closing = false, matrix, zoom;
  const meshes = new Map();
  const stand = id("model-stand");
  let standAngle = .72, standFrame;
  stand.onclick = () => {
    const open = stand.getAttribute("aria-pressed") !== "true";
    stand.setAttribute("aria-pressed",String(open));
    cancelAnimationFrame(standFrame);
    const from = standAngle, to = open ? .72 : 0, start = performance.now();
    function tick(now) {
      const t = reduced.matches ? 1 : Math.max(0,Math.min(1,(now-start)/380));
      standAngle = from+(to-from)*t*t*(3-2*t);
      redraw();
      if (t<1) standFrame = requestAnimationFrame(tick);
    }
    standFrame = requestAnimationFrame(tick);
  };
  let progress = 0, motion = 0, turn = 0;
  const fingers = new Map();
  function loadMesh(nikko) {
    const url = nikko ? "nikko-data.js" : "model-data.js";
    if (!meshes.has(url)) meshes.set(url,new Promise((resolve,reject) => {
      const script = document.createElement("script");
      script.src = url;
      function failed() {
        script.remove();
        meshes.delete(url);
        reject(new Error(url));
      }
      script.onerror = failed;
      script.onload = () => {
        const mesh = nikko ? window.nikkoMesh : window.badgeMesh;
        if (!mesh?.vertices || !mesh.indices || !mesh.parts?.length) return failed();
        resolve(mesh);
      };
      document.head.append(script);
    }));
    return meshes.get(url);
  }
  function redraw() {
    if (!scene || !dialog.open || frame || motion || turn) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (dialog.open) scene?.draw(matrix,zoom);
    });
  }
  function updateTexture() {
    if (!scene || !dialog.open) return;
    scene.upload(!id("empty").hidden ? artwork(false) : id("mode-media").getAttribute("aria-pressed") === "true" ? media : screen);
    redraw();
  }
  for (const canvas of [screen,media]) canvas.addEventListener("badge-frame", updateTexture);
  new ResizeObserver(redraw).observe(orbit);

  let generation = 0;
  function discardScene() {
    orbit.replaceChildren();
    scene?.dispose();
    scene = null;
  }
  function enable(on) {
    toggle.setAttribute("aria-pressed",String(on));
    expand.hidden = !on;
    if (!on) {
      generation++;
      expand.disabled = false;
      discardScene();
    }
  }
  let enabled = true;
  try { enabled = localStorage.getItem("beambox-3d") !== "off"; } catch {}
  enable(enabled);
  toggle.onclick = () => {
    enable(expand.hidden);
    try { localStorage.setItem("beambox-3d",expand.hidden ? "off" : "on"); } catch {}
  };

  // Interpolate the shortest rotation from identity to m.
  function rotationPath(m) {
    const cosine = Math.max(-1,Math.min(1,(m.m11+m.m22+m.m33-1)/2));
    const degrees = Math.acos(cosine)*180/Math.PI;
    let axis = [m.m23-m.m32,m.m31-m.m13,m.m12-m.m21];
    if (Math.hypot(...axis)<1e-6) {
      if (cosine>0) return () => m;
      // At a half-turn, the longest column of R + I lies on the axis.
      axis = [[1+m.m11,m.m12,m.m13],[m.m21,1+m.m22,m.m23],[m.m31,m.m32,1+m.m33]]
        .reduce((a,b) => Math.hypot(...a)>Math.hypot(...b) ? a : b);
    }
    return t => new DOMMatrix().rotateAxisAngle(...axis,degrees*t);
  }

  function transition(reverse) {
    cancelAnimationFrame(motion);
    cancelAnimationFrame(frame);
    frame = 0;
    const from = progress, to = reverse ? 0 : 1;
    const duration = reduced.matches ? 0 : (reverse ? 480 : 540)*Math.sqrt(Math.abs(to-from));
    const rotationAt = rotationPath(matrix);
    const rect = stage.getBoundingClientRect();
    const badge = stage.querySelector(".device").getBoundingClientRect();
    const w = orbit.clientWidth, h = orbit.clientHeight;
    const dx = badge.left + (badge.width-w)/2;
    const dy = badge.top + (badge.height-h)/2;
    const scale = badge.width / Math.min(w*.85,h*.69);
    let start;
    function tick(now) {
      if (now !== undefined) start ??= now;
      const t = !duration ? 1 : now === undefined ? 0 : Math.min(1,(now-start)/duration);
      progress = from + (to-from)*t*t*(3-2*t);
      const p = progress, q = 1-p;
      dialog.style.clipPath = `inset(${rect.top*q}px ${(w-rect.right)*q}px ${(h-rect.bottom)*q}px ${rect.left*q}px round ${12*q}px)`;
      dialog.style.opacity = Math.min(1,p*6);
      dialog.style.setProperty("--tools-opacity", Math.max(0,1-q*4));
      orbit.style.transform = `translate(${dx*q}px,${dy*q}px) scale(${scale*q+p})`;
      scene?.draw(rotationAt(p),1+(zoom-1)*p);
      if (t<1) {
        motion = requestAnimationFrame(tick);
        return;
      }
      motion = 0;
      if (reverse) {
        dialog.close();
        closing = false;
      }
      dialog.style.clipPath = dialog.style.opacity = orbit.style.transform = "";
      dialog.style.removeProperty("--tools-opacity");
    }
    tick();
  }
  // Limit retries per opening, including context losses during the first draw.
  let attempts;
  async function ensureScene(token, nikko) {
    const current = () => token === generation && !expand.hidden && nikko === BadgePalette.current.metallic;
    if (scene && (scene.isNikko !== nikko || scene.lost())) discardScene();
    while (!scene && attempts < 3) {
      const attempt = attempts++;
      if (attempt) await new Promise(resolve => setTimeout(resolve, attempt * 180));
      if (!current()) return false;
      let gl;
      try {
        const mesh = await loadMesh(nikko);
        if (!current()) return false;
        const canvas = document.createElement("canvas");
        const options = { antialias: attempt < 2 };
        if (!attempt) options.powerPreference = "low-power";
        gl = canvas.getContext(attempt === 1 ? "webgl2" : "webgl", options);
        if (!gl || gl.isContextLost()) throw Error("WebGL unavailable");
        const next = renderer(gl,mesh,nikko);
        if (next.lost()) throw Error("WebGL context lost during setup");
        canvas.addEventListener("webglcontextlost", async () => {
          if (scene !== next) return;
          scene = null;
          canvas.remove();
          if (!dialog.open || closing) return;
          if (await ensureScene(generation,nikko)) updateTexture();
        }, {once:true});
        orbit.replaceChildren(canvas);
        scene = next;
      } catch (error) {
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        if (attempts === 3) console.warn("3D initialization:",error);
      }
    }
    if (!current()) return false;
    if (!scene) {
      try {
        const mesh = await loadMesh(nikko);
        if (!current()) return false;
        // A canvas previously bound to WebGL cannot be reused for 2D drawing.
        const canvas = document.createElement("canvas");
        scene = softwareViewer(canvas,mesh,nikko,() => standAngle);
        orbit.replaceChildren(canvas);
      } catch (error) {
        if (!current()) return false;
        console.warn("3D fallback:", error);
      }
    }
    id("model-error").hidden = Boolean(scene);
    return true;
  }

  expand.onclick = async () => {
    if (dialog.open || expand.hidden || expand.disabled) return;
    const token = ++generation;
    attempts = 0;
    expand.disabled = true;
    try {
      if (!await ensureScene(token,BadgePalette.current.metallic)) return;
    } finally {
      if (token === generation) expand.disabled = false;
    }
    matrix = scene?.isNikko ? new DOMMatrix().rotate(-28,-53,-6) : new DOMMatrix().rotate(-16,29,14);
    zoom = 1;
    dialog.showModal();
    updateTexture();
    transition(false);
  };
  function close() {
    if (closing) return;
    generation++;
    stopTurn();
    closing = true;
    fingers.clear();
    transition(true);
  }
  id("model-close").onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  function stopTurn() {
    cancelAnimationFrame(turn);
    turn = 0;
  }
  function face(back) {
    if (motion || !scene) return;
    stopTurn();
    const from = matrix, initialZoom = zoom;
    const target = new DOMMatrix().rotate(0,back ? 180 : 0,0);
    const rotateBy = rotationPath(target.multiply(from.inverse()));
    const start = performance.now();
    function tick(now) {
      const t = reduced.matches ? 1 : Math.max(0,Math.min(1,(now-start)/580));
      const p = t*t*(3-2*t);
      matrix = t===1 ? target : rotateBy(p).multiply(from);
      zoom = initialZoom + (1-initialZoom)*p;
      scene?.draw(matrix,zoom);
      turn = t<1 ? requestAnimationFrame(tick) : 0;
    }
    turn = requestAnimationFrame(tick);
  }
  function rotate(dx,dy,roll=0) {
    if (motion) return;
    stopTurn();
    matrix.preMultiplySelf(new DOMMatrix().rotate(dy,dx,roll));
    redraw();
  }
  function magnify(factor) {
    if (motion) return;
    stopTurn();
    zoom = Math.min(2.6,Math.max(.55,zoom*factor));
    redraw();
  }
  id("model-front").onclick = () => face(false);
  id("model-back").onclick = () => face(true);
  id("zoom-in").onclick = () => magnify(1.2);
  id("zoom-out").onclick = () => magnify(1/1.2);
  orbit.onwheel = event => {
    event.preventDefault();
    magnify(Math.exp(-event.deltaY*.0015));
  };
  orbit.onpointerdown = e => {
    if (motion || !scene || e.button!==0 || fingers.size>=2) return;
    stopTurn();
    orbit.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e);
  };
  orbit.onlostpointercapture = e => fingers.delete(e.pointerId);
  orbit.onpointermove = e => {
    const prev = fingers.get(e.pointerId);
    if (!prev || !scene) return;
    fingers.set(e.pointerId,e);
    if (fingers.size===2) {
      const other = [...fingers.values()].find(p=>p!==e);
      const distance = p => Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);
      const angle = p => Math.atan2(other.clientY-p.clientY,p.clientX-other.clientX);
      magnify(distance(e)/Math.max(1,distance(prev)));
      rotate(0,0,(angle(e)-angle(prev))*180/Math.PI);
    } else {
      const speed = 235/Math.min(orbit.clientWidth,orbit.clientHeight);
      const dx = (e.clientX-prev.clientX)*speed;
      if (e.shiftKey) rotate(0,0,-dx);
      else rotate(dx,(e.clientY-prev.clientY)*speed);
    }
  };
  dialog.onkeydown = e => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    const steps = {ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]};
    if (scene && Object.hasOwn(steps,e.key)) {
      e.preventDefault();
      rotate(...steps[e.key]);
    }
  };
})();
