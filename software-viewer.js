"use strict";

// Canvas fallback for browsers that cannot create or keep a WebGL context.
// The mesh, camera, screen texture and hinge angle are shared with viewer.js.
function softwareViewer(canvas, mesh, isNikko, getStandAngle) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  const decode = data => Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer;
  const vertices = new Int16Array(decode(mesh.vertices));
  const indices = new Uint16Array(decode(mesh.indices));
  const count = vertices.length / 6;
  const parts = new Array(count);
  for (const [part, start, length] of mesh.parts) {
    for (let i = start; i < start + length; i++) parts[indices[i]] = part;
  }
  const x = new Float32Array(count), y = new Float32Array(count), depth = new Float32Array(count);
  const r = new Float32Array(count), g = new Float32Array(count), b = new Float32Array(count);
  const u = new Float32Array(count), v = new Float32Array(count);
  let pixels, zBuffer, texture;

  function project(m, scale) {
    const [red,green,blue] = BadgePalette.current.rgb;
    const angle = getStandAngle(), cos = Math.cos(angle), sin = Math.sin(angle);
    for (let i = 0; i < count; i++) {
      const part = parts[i], j = 6*i;
      const px = vertices[j]/1000, nx = vertices[j+3]/32767;
      let py = vertices[j+1]/1000, pz = vertices[j+2]/1000;
      let ny = vertices[j+4]/32767, nz = vertices[j+5]/32767;
      if (part === "stand") {
        const dy = py - 12.65, dz = pz + 10.3;
        py = 12.65 + cos*dy - sin*dz;
        pz = -10.3 + sin*dy + cos*dz;
        const oldY = ny;
        ny = cos*oldY - sin*nz;
        nz = sin*oldY + cos*nz;
      }
      const w = 1/(1-(m.m13*px + m.m23*py + m.m33*pz)/310);
      x[i] = canvas.width/2 + scale*w*(m.m11*px + m.m21*py + m.m31*pz);
      y[i] = canvas.height/2 - scale*w*(m.m12*px + m.m22*py + m.m32*pz);
      depth[i] = w;
      u[i] = w*px/45.72;
      v[i] = -w*py/45.72;

      const a = m.m11*nx + m.m21*ny + m.m31*nz;
      const h = m.m12*nx + m.m22*ny + m.m32*nz;
      const z = m.m13*nx + m.m23*ny + m.m33*nz;
      const key = Math.max(0, -.5*a + .67*h + .55*z);
      const edge = (1-Math.abs(z))**3;
      const strip = Math.max(0, 2*z*(-.77*a + .55*h + .32*z)-.32)**12;
      let base = .71 + .48*key + .24*Math.max(0,.74*a+.54*h-.4*z);
      let shine = .05*key + .11*strip + .1*edge;
      if (isNikko) {
        const band = 2*z*(.5*a+.83*h+.25*z)-.25;
        base = .74 + .26*key + .12*h + .28*Math.exp(-55*(band-.57)**2);
        shine = .14*Math.exp(-110*(band+.67)**2) + .16*strip + .09*edge;
      }
      switch (part) {
        case "glass": base = 0; shine = .025 + .095*strip + .09*edge; break;
        case "pin": case "pivot": case "clasp":
          base = 0;
          shine = .49 + .34*Math.sin(10*z*h+3.6*z*a) + .35*h*z + .5*strip + .28*edge;
          break;
        case "usb": base = 0; shine = .03+.09*key; break;
        case "rim": case "tongue": base = 0; shine = .1+.18*key+.35*strip; break;
        case "groove": base *= .52; break;
        case "keys": base *= 1.06; break;
      }
      r[i] = 255*(base*red + shine);
      g[i] = 255*(base*green + shine);
      b[i] = 255*(base*blue + shine);
    }
  }

  function triangle(i,j,k) {
    const {width,height,data} = pixels;
    const ax = x[i], ay = y[i], bx = x[j]-ax, by = y[j]-ay, cx = x[k]-ax, cy = y[k]-ay;
    const area = bx*cy - by*cx;
    if (Math.abs(area) < .001) return;
    const left = Math.max(0,Math.floor(Math.min(ax,x[j],x[k])));
    const right = Math.min(width,Math.ceil(Math.max(ax,x[j],x[k])));
    const top = Math.max(0,Math.floor(Math.min(ay,y[j],y[k])));
    const bottom = Math.min(height,Math.ceil(Math.max(ay,y[j],y[k])));
    const glass = parts[i] === "glass";
    for (let row = top; row < bottom; row++) {
      const dy = row+.5-ay;
      for (let col = left; col < right; col++) {
        const dx = col+.5-ax;
        const q = (dx*cy-dy*cx)/area, s = (dy*bx-dx*by)/area, p = 1-q-s;
        if (p < 0 || q < 0 || s < 0) continue;
        const at = row*width+col;
        const w = p*depth[i]+q*depth[j]+s*depth[k];
        if (w <= zBuffer[at]) continue;
        zBuffer[at] = w;
        const out = 4*at;
        data[out+3] = 255;
        if (glass && texture) {
          // Divide interpolated UVs by reciprocal camera distance for perspective.
          const tx = (p*u[i]+q*u[j]+s*u[k])/w, ty = (p*v[i]+q*v[j]+s*v[k])/w;
          if (tx*tx+ty*ty < .25) {
            const src = 4*(Math.floor((ty+.5)*texture.height)*texture.width + Math.floor((tx+.5)*texture.width));
            data[out] = texture.data[src];
            data[out+1] = texture.data[src+1];
            data[out+2] = texture.data[src+2];
            continue;
          }
        }
        data[out] = p*r[i]+q*r[j]+s*r[k];
        data[out+1] = p*g[i]+q*g[j]+s*g[k];
        data[out+2] = p*b[i]+q*b[j]+s*b[k];
      }
    }
  }

  return {
    isNikko,
    lost: () => Boolean(ctx.isContextLost?.()),
    dispose() { canvas.width = canvas.height = 0; },
    upload(source) {
      texture = source.getContext("2d").getImageData(0,0,source.width,source.height);
    },
    draw(matrix,zoom) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      // Bound the pixel cost even on high-DPI screens.
      const ratio = Math.min(devicePixelRatio,1.5,Math.sqrt(640000/(w*h)));
      const width = Math.round(w*ratio), height = Math.round(h*ratio);
      if (!pixels || width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
        pixels = ctx.createImageData(width,height);
        zBuffer = new Float32Array(width*height);
      }
      pixels.data.fill(0);
      zBuffer.fill(0);
      project(matrix,Math.min(width*.85,height*.69)*zoom/57);
      for (let i = 0; i < indices.length; i += 3) triangle(indices[i],indices[i+1],indices[i+2]);
      ctx.putImageData(pixels,0,0);
    },
  };
}
