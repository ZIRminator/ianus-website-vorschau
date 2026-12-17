/* An original, dependency-free WebGL illustration. The whole canvas is a single camera view. */
(() => {
  'use strict';
  const canvas = document.getElementById('infrastructure');
  const journey = document.querySelector('.journey');
  const journeyCopy = document.querySelector('.journey-copy');
  if (!canvas || !journey || !journeyCopy || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const storySteps = Array.from(journeyCopy.querySelectorAll('.scene-step'));

  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;
  const vertexSource = [
    'attribute vec3 aPosition; attribute vec3 aNormal; attribute vec3 aColor; attribute vec2 aMaterial;',
    'uniform mat4 uViewProjection; varying vec3 vNormal; varying vec3 vColor; varying vec3 vPosition; varying vec2 vMaterial;',
    'void main(){vNormal=aNormal; vColor=aColor; vPosition=aPosition; vMaterial=aMaterial; gl_Position=uViewProjection*vec4(aPosition,1.0);}'
  ].join('\n');
  const fragmentSource = [
    'precision mediump float; varying vec3 vNormal; varying vec3 vColor; varying vec3 vPosition; varying vec2 vMaterial;',
    'uniform vec3 uEye; uniform float uAlpha;',
    'void main(){',
    ' vec3 n=normalize(vNormal); vec3 view=normalize(uEye-vPosition);',
    ' vec3 key=normalize(vec3(-0.5,0.82,0.62)); vec3 fill=normalize(vec3(0.75,0.32,-0.5));',
    ' float diffuse=max(dot(n,key),0.0); float secondary=max(dot(n,fill),0.0);',
    ' vec3 halfVector=normalize(key+view); float metal=vMaterial.x;',
    ' float spec=pow(max(dot(n,halfVector),0.0),mix(17.0,66.0,metal));',
    ' float rim=pow(1.0-max(dot(n,view),0.0),3.0);',
    ' vec3 color=vColor*(0.47+0.46*diffuse+0.18*secondary)+vec3(0.90,0.96,0.90)*spec*(0.06+0.23*metal)+rim*metal*0.055;',
    ' color+=vColor*vMaterial.y*0.5;',
    ' gl_FragColor=vec4(clamp(color,0.0,1.0),uAlpha);',
    '}'
  ].join('\n');

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Scene shader:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }
  const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) return;
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Scene program:', gl.getProgramInfoLog(program));
    return;
  }
  gl.useProgram(program);

  const material = (color, metal = 0, glow = 0) => ({color, metal, glow});
  const M = {
    rail: material([.20,.24,.27],.78),
    edge: material([.43,.48,.48],.90),
    chassis: material([.30,.35,.36],.80),
    panel: material([.105,.135,.15],.67),
    inset: material([.045,.065,.07],.18),
    metal: material([.65,.70,.68],.92),
    bright: material([.80,.84,.80],.88),
    darkMetal: material([.25,.29,.29],.82),
    board: material([.16,.27,.22],.14),
    pcb: material([.23,.37,.29],.18),
    chip: material([.10,.14,.14],.37),
    trace: material([.50,.65,.36],.40),
    green: material([.45,.75,.30],.18,.7),
    gold: material([.73,.63,.36],.75),
    cable: material([.13,.19,.19],.08),
    cableGreen: material([.32,.56,.30],.08),
    glass: material([.83,.92,.86],.75)
  };
  let data = [];
  function put(position, normal, mat) {
    data.push(position[0],position[1],position[2],normal[0],normal[1],normal[2],mat.color[0],mat.color[1],mat.color[2],mat.metal,mat.glow);
  }
  function tri(a,b,c,mat) { put(a.p,a.n,mat); put(b.p,b.n,mat); put(c.p,c.n,mat); }
  function flatTri(a,b,c,n,mat) { const aa={p:a,n},bb={p:b,n},cc={p:c,n}; tri(aa,bb,cc,mat); }
  function box(x,y,z,sx,sy,sz,mat) {
    const x0=x-sx/2,x1=x+sx/2,y0=y-sy/2,y1=y+sy/2,z0=z-sz/2,z1=z+sz/2;
    const faces=[
      [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]],
      [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1]],
      [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0]],
      [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]],
      [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0]],
      [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0]]
    ];
    for (const f of faces) { flatTri(f[0],f[1],f[2],f[4],mat); flatTri(f[0],f[2],f[3],f[4],mat); }
  }
  // Small rounded edges catch highlights so the enclosure reads as manufactured metal.
  function roundedBox(x,y,z,sx,sy,sz,r,mat) {
    const half=[sx/2,sy/2,sz/2];
    r=Math.min(r,half[0]*.45,half[1]*.45,half[2]*.45);
    const core=half.map(v=>v-r), origin=[x,y,z];
    function sample(axis,side,u,v,uu,vv) {
      const p=[0,0,0]; p[axis]=side*half[axis]; p[u]=uu; p[v]=vv;
      const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
      const base=p.map((n,i)=>clamp(n,core[i]));
      const delta=p.map((n,i)=>n-base[i]);
      const len=Math.hypot(delta[0],delta[1],delta[2])||1;
      const normal=delta.map(n=>n/len);
      return {p:base.map((n,i)=>n+normal[i]*r+origin[i]),n:normal};
    }
    for(let axis=0;axis<3;axis++) {
      const u=(axis+1)%3,v=(axis+2)%3;
      const us=[-half[u],-core[u],core[u],half[u]], vs=[-half[v],-core[v],core[v],half[v]];
      for(const side of [-1,1]) for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
        const a=sample(axis,side,u,v,us[i],vs[j]),b=sample(axis,side,u,v,us[i+1],vs[j]);
        const c=sample(axis,side,u,v,us[i+1],vs[j+1]),d=sample(axis,side,u,v,us[i],vs[j+1]);
        tri(a,b,c,mat); tri(a,c,d,mat);
      }
    }
  }
  function cylinder(x,y,z,r,length,axis,mat,segments=16) {
    function point(angle,end) {
      const c=Math.cos(angle)*r,s=Math.sin(angle)*r,d=(end-.5)*length;
      return axis==='y'?[x+c,y+d,z+s]:axis==='x'?[x+d,y+c,z+s]:[x+c,y+s,z+d];
    }
    const normal=axis==='y'?[0,1,0]:axis==='x'?[1,0,0]:[0,0,1];
    const top=axis==='y'?[x,y+length/2,z]:axis==='x'?[x+length/2,y,z]:[x,y,z+length/2];
    const bottom=axis==='y'?[x,y-length/2,z]:axis==='x'?[x-length/2,y,z]:[x,y,z-length/2];
    for(let i=0;i<segments;i++) {
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments,mid=(a+b)/2,c=Math.cos(mid),s=Math.sin(mid);
      const side=axis==='y'?[c,0,s]:axis==='x'?[0,c,s]:[c,s,0];
      const p00=point(a,0),p01=point(a,1),p10=point(b,0),p11=point(b,1);
      flatTri(p00,p10,p11,side,mat); flatTri(p00,p11,p01,side,mat);
      flatTri(top,p01,p11,normal,mat); flatTri(bottom,p10,p00,normal.map(v=>-v),mat);
    }
  }
  function ring(x,y,z,r,tube,axis,mat,segments=20,sides=5) {
    function at(a,b) {
      const radial=r+tube*Math.cos(b), ca=Math.cos(a),sa=Math.sin(a), cb=Math.cos(b),sb=Math.sin(b);
      return axis==='x'
        ? {p:[x+tube*sb,y+radial*ca,z+radial*sa],n:[sb,ca*cb,sa*cb]}
        : {p:[x+radial*ca,y+radial*sa,z+tube*sb],n:[ca*cb,sa*cb,sb]};
    }
    for(let i=0;i<segments;i++) for(let j=0;j<sides;j++) {
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments,c=j*Math.PI*2/sides,d=(j+1)*Math.PI*2/sides;
      const p=at(a,c),q=at(b,c),r1=at(b,d),s=at(a,d);
      tri(p,q,r1,mat); tri(p,r1,s,mat);
    }
  }
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const norm=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function cable(points, radius, mat, sides=8) {
    for(let i=0;i<points.length-1;i++) {
      const a=points[i],b=points[i+1],dir=norm(sub(b,a));
      const ref=Math.abs(dir[1])>.9?[1,0,0]:[0,1,0];
      const right=norm(cross(dir,ref)),up=norm(cross(right,dir));
      function point(p,angle) {
        const n=right.map((v,k)=>v*Math.cos(angle)+up[k]*Math.sin(angle));
        return {p:p.map((v,k)=>v+n[k]*radius),n};
      }
      for(let j=0;j<sides;j++) {
        const q=j*Math.PI*2/sides,r=(j+1)*Math.PI*2/sides;
        const p0=point(a,q),p1=point(a,r),p2=point(b,r),p3=point(b,q);
        tri(p0,p1,p2,mat); tri(p0,p2,p3,mat);
      }
    }
  }
  function screw(x,y,z,r=.022) {
    cylinder(x,y,z,r,.012,'z',M.metal,12);
    box(x,y,z+.008,r*1.25,.006,.008,M.inset);
    box(x,y,z+.009,.006,r*1.25,.008,M.inset);
  }
  function fan(x,y,z) {
    cylinder(x,y,z,.093,.014,'z',M.inset,22);
    ring(x,y,z+.011,.081,.008,'z',M.edge,22,5);
    ring(x,y,z+.012,.052,.004,'z',M.darkMetal,18,4);
    for(let a=0;a<5;a++) {
      const angle=a*Math.PI*2/5, q=angle+.52;
      const center=[x,y,z+.019];
      const outer=[x+Math.cos(angle)*.066,y+Math.sin(angle)*.066,z+.019];
      const outer2=[x+Math.cos(q)*.065,y+Math.sin(q)*.065,z+.019];
      flatTri(center,outer,outer2,[0,0,1],M.darkMetal);
    }
    cylinder(x,y,z+.023,.017,.009,'z',M.metal,12);
  }

  // Rack frame, floor and anodised rails.
  roundedBox(0,.04,0,3.55,.18,2.52,.045,M.rail);
  roundedBox(0,.145,0,3.40,.07,2.36,.018,M.edge);
  for(const x of [-1.62,1.62]) for(const z of [-1.09,1.09]) {
    roundedBox(x,2.14,z,.11,4.24,.11,.022,M.rail);
    box(x,2.14,z+.059,.026,4.05,.012,M.edge);
    for(let i=0;i<24;i++) box(x, .32+i*.155,z+.067,.022,.042,.008,M.inset);
  }
  for(const y of [.22,4.12]) {
    for(const z of [-1.09,1.09]) roundedBox(0,y,z,3.30,.11,.11,.018,M.rail);
    for(const x of [-1.62,1.62]) roundedBox(x,y,0,.11,.11,2.26,.018,M.rail);
  }
  box(0,4.16,0,3.30,.04,2.17,M.chassis);
  for(let i=0;i<17;i++) box(-1.32+i*.165,4.185,.06,.085,.01,1.32,M.inset);

  // Five open trays reveal different kinds of electronics and real front-panel details.
  for(let shelf=0;shelf<5;shelf++) {
    const y=.43+shelf*.71;
    roundedBox(0,y,-.04,2.94,.13,1.90,.025,M.chassis);
    roundedBox(0,y+.15,.92,2.94,.32,.16,.025,M.panel);
    for(const x of [-1.40,1.40]) {
      roundedBox(x,y+.16,.99,.065,.30,.15,.012,M.metal);
      screw(x,y+.24,1.075,.016); screw(x,y+.08,1.075,.016);
      box(x,y+.22,-.07,.06,.20,1.76,M.darkMetal);
    }
    roundedBox(0,y+.10,-.10,2.68,.04,1.53,.014,M.board);
    for(let k=0;k<4;k++) {
      const x=-.98+k*.62, z=-.30+(k%2)*.08;
      roundedBox(x,y+.17,z,.36,.10,.39,.015,M.chip);
      roundedBox(x,y+.23,z,.32,.04,.35,.009,M.metal);
      for(let f=0;f<8;f++) box(x+(f-3.5)*.037,y+.265,z,.013,.055,.32,M.edge);
      for(let pin=0;pin<6;pin++) {
        box(x-.20,y+.16,z-.15+pin*.06,.035,.012,.018,M.gold);
        box(x+.20,y+.16,z-.15+pin*.06,.035,.012,.018,M.gold);
      }
    }
    // Memory modules, capacitors and engraved-looking tracks on each board.
    for(let row=0;row<2;row++) {
      const zz=.16+row*.16;
      box(.02,y+.15,zz,1.95,.07,.07,M.pcb);
      for(let k=0;k<16;k++) box(-.86+k*.115,y+.19,zz,.07,.02,.055,M.chip);
      for(const x of [-1.03,1.03]) box(x,y+.16,zz,.03,.095,.08,M.bright);
    }
    for(let k=0;k<13;k++) {
      const x=-1.12+k*.18;
      cylinder(x,y+.17,-.70,.022,.12,'y',k%3===0?M.metal:M.inset,10);
      box(x,y+.125,.48,.012,.008,.28,M.trace);
      box(x+.06,y+.126,.60,.12,.008,.012,M.trace);
      for(let row=0;row<2;row++) box(x,y+.14,.60+row*.07,.04,.025,.025,k%4===0?M.metal:M.chip);
    }
    if(shelf<2) {
      // Storage drawers with individual latches and activity lights.
      for(let k=0;k<8;k++) {
        const x=-1.15+k*.328;
        roundedBox(x,y+.15,1.015,.285,.245,.035,.010,M.inset);
        roundedBox(x,y+.15,1.038,.255,.215,.025,.009,M.darkMetal);
        box(x,y+.13,1.054,.20,.012,.006,M.rail);
        box(x-.08,y+.205,1.055,.028,.015,.008,M.green);
        box(x+.095,y+.15,1.055,.018,.12,.008,M.metal);
      }
    } else if(shelf<4) {
      for(let k=0;k<3;k++) fan(-.96+k*.27,y+.15,1.015);
      for(let row=0;row<3;row++) for(let k=0;k<15;k++) box(-.03+k*.067,y+.095+row*.052,1.015,.035,.018,.009,M.inset);
      for(let k=0;k<4;k++) box(1.02+k*.07,y+.20,1.02,.035,.025,.01,k===0?M.green:M.metal);
      roundedBox(.97,y+.095,1.025,.30,.045,.02,.008,M.edge);
    } else {
      // A network switch: paired ports and small status indicators.
      for(let k=0;k<12;k++) {
        const x=-1.15+k*.19;
        box(x,y+.13,1.02,.14,.14,.018,M.inset);
        box(x,y+.16,1.032,.105,.025,.008,M.gold);
        box(x,y+.245,1.032,.025,.012,.008,k%3===0?M.green:M.metal);
      }
      for(let k=0;k<3;k++) roundedBox(1.10+k*.095,y+.14,1.025,.072,.15,.025,.008,M.metal);
    }
  }
  // Bundled cables route along the rear of the rack.
  for(let k=0;k<5;k++) {
    const x=1.25-k*.095, z=-.75-k*.045;
    cable([[x,.40,z],[x+.04,1.0,z],[x+.08,1.8,z],[x+.04,2.6,z],[x-.03,3.3,z],[x-.32,3.72,z-.10]],.021,k===2?M.cableGreen:M.cable,8);
  }
  const rackVertices=data; data=[];

  // Side walls form one continuous interior rather than separate flat scenes.
  for(let layer=0;layer<9;layer++) {
    const z=-2.3-layer*1.48;
    for(const sign of [-1,1]) {
      const x=sign*(2.15+.12*Math.sin(layer*.8));
      roundedBox(x,2.14,z,.12,3.70,1.04,.025,M.board);
      box(x-sign*.075,2.14,z,.028,3.48,.93,M.rail);
      for(let row=0;row<5;row++) {
        const yy=.77+row*.68;
        roundedBox(x-sign*.11,yy,z,.07,.42,.49,.015,M.panel);
        if(layer>=3 && layer<=5) {
          cylinder(x-sign*.16,yy,z,.17,.025,'x',M.metal,24);
          ring(x-sign*.178,yy,z,.13,.009,'x',M.edge,24,5);
          cylinder(x-sign*.19,yy,z,.055,.018,'x',M.darkMetal,20);
          cylinder(x-sign*.205,yy,z,.019,.012,'x',M.green,12);
        } else {
          box(x-sign*.155,yy,z,.03,.25,.30,M.chip);
          for(let pin=0;pin<6;pin++) {
            box(x-sign*.18,yy-.16+pin*.063,z-.19,.012,.016,.09,M.metal);
            box(x-sign*.18,yy-.16+pin*.063,z+.19,.012,.016,.09,M.metal);
          }
          for(let f=0;f<5;f++) box(x-sign*.18,yy-.10+f*.05,z,.02,.012,.25,M.edge);
        }
        box(x-sign*.19,yy+.255,z-.25,.014,.025,.035,(row+layer)%3===0?M.green:M.gold);
      }
      for(let line=0;line<6;line++) box(x-sign*.17,.40+line*.11,z,.014,.012,.95,line%2?M.trace:M.edge);
    }
    box(0,.21,z,3.94,.045,.065,M.edge);
    box(0,4.04,z,3.94,.045,.065,M.edge);
    box(0,.26,z+.16,3.35,.012,.018,M.trace);
  }
  for(const sign of [-1,1]) for(let n=0;n<4;n++) {
    box(sign*(1.71+n*.11),.32+n*.09,-8.1,.018,.018,13.3,n===1?M.green:M.edge);
    box(sign*(1.71+n*.11),3.92-n*.09,-8.1,.018,.018,13.3,n===1?M.trace:M.edge);
  }
  const corridorVertices=data; data=[];
  // A faint transparent side panel adds a glass-like reflection without hiding the internals.
  box(1.675,2.16,0,.018,3.74,2.00,M.glass);
  const glassVertices=data; data=[];

  // Additional, generic 3D equipment. Each model lives in the same world as the rack;
  // there are no screen-space drawings or pictures over the camera view.
  function displayBase(z, width, depth) {
    roundedBox(0,.28,z,width+.32,.16,depth+.32,.035,M.rail);
    roundedBox(0,.39,z,width+.12,.07,depth+.12,.018,M.edge);
  }
  function serverModel(z) {
    displayBase(z,3.6,2.30);
    // A cutaway chassis exposes a board, paired processors and memory.
    roundedBox(0,.56,z,3.60,.30,2.30,.035,M.chassis);
    roundedBox(0,.80,z+1.02,3.54,.56,.20,.022,M.panel);
    for (const x of [-1.72,1.72]) {
      roundedBox(x,.83,z,.10,.53,2.03,.018,M.rail);
      screw(x,1.00,z+1.14,.017); screw(x,.65,z+1.14,.017);
    }
    roundedBox(0,.76,z-.98,3.36,.40,.12,.02,M.darkMetal);
    box(0,.72,z-.08,3.30,.04,1.78,M.board);
    for(const x of [-.70,.57]) {
      roundedBox(x,.85,z-.28,.65,.16,.66,.025,M.chip);
      roundedBox(x,.96,z-.28,.59,.08,.60,.015,M.metal);
      for(let fin=0;fin<9;fin++) box(x+(fin-4)*.060,1.035,z-.28,.018,.12,.55,M.edge);
      for(let p=0;p<7;p++) {
        box(x-.36,.82,z-.53+p*.08,.05,.015,.025,M.gold);
        box(x+.36,.82,z-.53+p*.08,.05,.015,.025,M.gold);
      }
    }
    for(let row=0;row<3;row++) {
      const zz=z+.30+row*.16;
      box(0,.84,zz,2.48,.13,.07,M.pcb);
      for(let k=0;k<15;k++) box(-1.12+k*.16,.92,zz,.10,.045,.055,M.chip);
      for(const x of [-1.25,1.25]) box(x,.87,zz,.035,.16,.09,M.bright);
    }
    for(let k=0;k<7;k++) {
      const x=-1.24+k*.415;
      roundedBox(x,.80,z+1.135,.36,.41,.035,.008,M.inset);
      roundedBox(x,.80,z+1.16,.33,.38,.025,.008,M.darkMetal);
      box(x-.10,.94,z+1.176,.035,.018,.009,k%2?M.gold:M.green);
      box(x+.105,.80,z+1.176,.025,.24,.009,M.metal);
    }
    for(let i=0;i<9;i++) {
      const x=-1.42+i*.35;
      cylinder(x,.80,z-.75,.028,.13,'y',i%3?M.inset:M.metal,10);
      box(x,.75,z+.80,.012,.008,.20,M.trace);
    }
  }
  function storageModel(z) {
    displayBase(z,3.75,2.15);
    roundedBox(0,1.03,z,3.75,1.20,2.15,.055,M.chassis);
    roundedBox(0,1.03,z+1.07,3.58,1.08,.12,.025,M.panel);
    for(const x of [-1.78,1.78]) {
      roundedBox(x,1.03,z+1.15,.10,1.08,.12,.015,M.metal);
      screw(x,1.43,z+1.22,.018); screw(x,.63,z+1.22,.018);
    }
    // Sixteen individual drive trays with latches and status indicators.
    for(let row=0;row<2;row++) for(let col=0;col<8;col++) {
      const x=-1.46+col*.417, y=.77+row*.50;
      roundedBox(x,y,z+1.15,.38,.45,.05,.01,M.inset);
      roundedBox(x,y,z+1.18,.34,.41,.026,.008,M.darkMetal);
      box(x-.105,y+.12,z+1.198,.035,.022,.01,(row+col)%3?M.green:M.gold);
      box(x+.105,y,z+1.198,.024,.29,.01,M.metal);
      box(x-.02,y-.12,z+1.198,.18,.018,.008,M.rail);
    }
    for(let n=0;n<17;n++) box(-1.40+n*.175,1.64,z-.15,.09,.015,1.30,M.darkMetal);
    for(let n=0;n<4;n++) box(1.86,.68+n*.22,z-.30,.016,.06,1.05,M.rail);
  }
  function networkModel(z) {
    displayBase(z,3.70,2.05);
    // Two rack appliances: an access switch and a security gateway.
    for(let unit=0;unit<2;unit++) {
      const y=.65+unit*.55, front=z+1.0;
      roundedBox(0,y,z,3.70,.43,2.05,.035,unit?M.darkMetal:M.chassis);
      roundedBox(0,y,front,3.58,.36,.12,.018,M.panel);
      for(const x of [-1.76,1.76]) {
        roundedBox(x,y,front+.07,.09,.36,.09,.012,M.metal);
        screw(x,y+.10,front+.12,.015); screw(x,y-.10,front+.12,.015);
      }
      for(let p=0;p<12;p++) {
        const x=-1.35+p*.205;
        box(x,y-.025,front+.07,.16,.18,.018,M.inset);
        box(x,y+.025,front+.085,.12,.022,.01,M.gold);
        box(x-.045,y+.135,front+.085,.027,.014,.01,p%3?M.green:M.gold);
      }
      for(let p=0;p<3;p++) {
        const x=1.30+p*.12;
        roundedBox(x,y-.02,front+.08,.09,.19,.04,.008,M.metal);
        box(x,y-.02,front+.105,.065,.13,.009,M.inset);
      }
      for(let vent=0;vent<12;vent++) box(-1.45+vent*.11,y+.225,z-.30,.055,.012,1.15,M.inset);
    }
    for(let n=0;n<4;n++) {
      const x=.55+n*.18;
      cable([[x,1.10,z-.99],[x,1.13,z-1.28],[x+.25,1.2,z-1.48],[x+.66,1.25,z-1.50]],.023,n===1?M.cableGreen:M.cable,8);
    }
  }
  serverModel(-21); const serverVertices=data; data=[];
  storageModel(-32); const storageVertices=data; data=[];
  networkModel(-43); const networkVertices=data; data=[];

  function upload(values) {
    const vertices=new Float32Array(values), buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    return {buffer,count:vertices.length/11};
  }
  const rack=upload(rackVertices), corridor=upload(corridorVertices), glass=upload(glassVertices);
  const server=upload(serverVertices), storage=upload(storageVertices), network=upload(networkVertices);
  data=null;
  const attributes=[['aPosition',3,0],['aNormal',3,12],['aColor',3,24],['aMaterial',2,36]];
  const locations=attributes.map(([name,size,offset])=>({loc:gl.getAttribLocation(program,name),size,offset}));
  function bindMesh(mesh) {
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    for(const {loc,size,offset} of locations) if(loc>=0) {gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,44,offset);}
  }
  const matrixLocation=gl.getUniformLocation(program,'uViewProjection');
  const eyeLocation=gl.getUniformLocation(program,'uEye'), alphaLocation=gl.getUniformLocation(program,'uAlpha');
  function lookAt(eye,target) {
    const z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
    return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
  }
  function perspective(fov,aspect,near,far,offsetX,offsetY) {
    const f=1/Math.tan(fov/2),nf=1/(near-far);
    return [f/aspect,0,0,0,0,f,0,0,offsetX,offsetY,(far+near)*nf,-1,0,0,2*far*near*nf,0];
  }
  function multiply(a,b) {
    const out=new Float32Array(16);
    for(let c=0;c<4;c++) for(let r=0;r<4;r++) out[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
    return out;
  }
  // The original four-stop camera move is preserved before the new hardware journey.
  const initialFrames=[
    {t:0,eye:[6.5,4.8,11.0],target:[0,2.1,0]},
    {t:.19,eye:[4.1,3.7,6.4],target:[0,2.15,-.25]},
    {t:.39,eye:[1.35,2.65,2.8],target:[0,2.0,-2.5]},
    {t:.58,eye:[.35,2.25,-2.7],target:[0,2.1,-7]},
    {t:.79,eye:[-.25,2.2,-6.1],target:[0,2.1,-10]},
    {t:1,eye:[.25,2.4,-10.0],target:[0,2.1,-14]}
  ];
  // The following positions are in the same 3D world, spaced by actual story panels.
  const serviceFrames=[
    {t:3.00,eye:[.25,2.4,-10],target:[0,2.1,-14]},
    {t:3.34,eye:[.30,2.5,-13.1],target:[0,1.35,-20]},
    {t:3.76,eye:[1.65,2.9,-15.6],target:[0,1.0,-21]},
    {t:4.08,eye:[3.35,2.95,-16.3],target:[0,.95,-21]},
    {t:4.42,eye:[2.35,2.55,-17.1],target:[0,.95,-21]},
    {t:4.75,eye:[4.4,2.95,-20.4],target:[0,1.05,-27]},
    {t:5.06,eye:[3.55,2.9,-27.1],target:[0,1.05,-32]},
    {t:5.42,eye:[2.35,2.45,-27.8],target:[0,1.05,-32]},
    {t:5.75,eye:[4.4,2.9,-31.6],target:[0,1.0,-38]},
    {t:6.06,eye:[3.55,2.8,-38.1],target:[0,.9,-43]},
    {t:6.42,eye:[2.25,2.4,-38.9],target:[0,.9,-43]},
    {t:7.00,eye:[3.6,2.8,-37.4],target:[0,.9,-43]}
  ];
  function interpolateCamera(frames,t) {
    let i=0; while(i<frames.length-2 && t>frames[i+1].t) i++;
    const a=frames[i], b=frames[i+1], before=frames[Math.max(0,i-1)], after=frames[Math.min(frames.length-1,i+2)];
    const duration=b.t-a.t, q=Math.max(0,Math.min(1,(t-a.t)/duration));
    const h00=2*q*q*q-3*q*q+1, h10=q*q*q-2*q*q+q, h01=-2*q*q*q+3*q*q, h11=q*q*q-q*q;
    function interpolate(key) {
      return a[key].map((value,j)=>{
        const slopeA=(b[key][j]-before[key][j])/(b.t-before.t);
        const slopeB=(after[key][j]-a[key][j])/(after.t-a.t);
        return h00*value+h10*duration*slopeA+h01*b[key][j]+h11*duration*slopeB;
      });
    }
    return {eye:interpolate('eye'), target:interpolate('target')};
  }
  const clamp01=value=>Math.max(0,Math.min(1,value));
  const smooth=value=>{const x=clamp01(value);return x*x*(3-2*x);};
  function storyPosition() {
    const scroll=-journeyCopy.getBoundingClientRect().top;
    for(let i=storySteps.length-1;i>=0;i--) {
      const start=storySteps[i].offsetTop;
      if(scroll>=start || i===0) {
        const end=i+1<storySteps.length ? storySteps[i+1].offsetTop : journeyCopy.offsetHeight;
        return i+clamp01((scroll-start)/Math.max(1,end-start));
      }
    }
    return 0;
  }
  let scheduled=false;
  function draw(mesh,alpha,transparent) {
    gl.uniform1f(alphaLocation,alpha); bindMesh(mesh);
    if(transparent) {gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
    else {gl.disable(gl.BLEND);gl.depthMask(true);}
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function render() {
    scheduled=false;
    const bounds=journey.getBoundingClientRect();
    // Do not redraw the 3D scene once the reader has left the journey.
    if(bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
    const dpr=Math.min(window.devicePixelRatio||1,1.5);
    const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;}
    const position=storyPosition(), initialProgress=clamp01(position/3);
    const camera=position<=3 ? interpolateCamera(initialFrames,initialProgress) : interpolateCamera(serviceFrames,Math.min(7,position));
    const small=window.matchMedia('(max-width:760px)').matches;
    // On a portrait screen the new devices need a wider view than the original rack.
    // Crossfade the wash at the same time so their details remain visible below the copy.
    const mobileHardware=small?smooth((position-3.15)/.55):0;
    canvas.parentElement.style.setProperty('--hardware-reveal',mobileHardware.toFixed(3));
    const view=lookAt(camera.eye,camera.target);
    const projection=perspective((43+35*mobileHardware)*Math.PI/180,w/h,.08,65,small?0:-.32,small?.50-.15*mobileHardware:0);
    gl.viewport(0,0,w,h); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.uniformMatrix4fv(matrixLocation,false,multiply(projection,view)); gl.uniform3fv(eyeLocation,camera.eye);
    draw(rack,1,false);
    const opacity=clamp01((initialProgress-.12)/.15)*(1-smooth((position-3.45)/.45));
    if(opacity>0) draw(corridor,opacity,opacity<.99);
    const glassAlpha=.16*Math.max(0,1-initialProgress/.35);
    if(glassAlpha>.01) draw(glass,glassAlpha,true);
    const serverAlpha=smooth((position-3.08)/.48)*(1-smooth((position-4.68)/.34));
    const storageAlpha=smooth((position-4.58)/.40)*(1-smooth((position-5.68)/.34));
    const networkAlpha=smooth((position-5.58)/.40);
    if(serverAlpha>.005) draw(server,serverAlpha,serverAlpha<.99);
    if(storageAlpha>.005) draw(storage,storageAlpha,storageAlpha<.99);
    if(networkAlpha>.005) draw(network,networkAlpha,networkAlpha<.99);
    gl.depthMask(true); gl.disable(gl.BLEND);
    const number=document.getElementById('scene-number');
    if(number) number.textContent=String(Math.min(7,Math.floor(position)+1)).padStart(2,'0');
  }
  function requestRender() { if(!scheduled) {scheduled=true;requestAnimationFrame(render);} }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();document.documentElement.classList.remove('scene-ready');});
  window.addEventListener('scroll',requestRender,{passive:true});
  window.addEventListener('resize',requestRender,{passive:true});
  document.documentElement.classList.add('scene-ready');
  requestRender();
})();
