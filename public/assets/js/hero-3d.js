// CN LOGISTICS — lightweight procedural 3D hero scenes.
// Three.js is loaded on demand; hero.js keeps the SVG fallback if WebGL/CDN is unavailable.
export async function mount3DScene(host, theme) {
  const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
  const canvas = document.createElement('canvas');
  canvas.className = 'hero-3d-canvas';
  Object.assign(canvas.style, {position:'absolute',inset:'0',width:'100%',height:'100%',display:'block',pointerEvents:'none'});
  host.appendChild(canvas);
  const scene = new THREE.Scene();
  const alpine = theme === 'alpine';
  scene.background = new THREE.Color(alpine ? 0x9eb7c2 : 0x10283b);
  scene.fog = new THREE.Fog(alpine ? 0x9eb7c2 : 0x10283b, 24, 105);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 180);
  camera.position.set(alpine ? 13 : 10, alpine ? 9 : 8, alpine ? 19 : 23);
  camera.lookAt(0, 3, 0);
  const renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:innerWidth>700, powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1 : 1.5));
  renderer.shadowMap.enabled = innerWidth > 700;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const hemi = new THREE.HemisphereLight(0xdcecff, alpine ? 0x263b32 : 0x172333, 2.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(alpine ? 0xffe6c1 : 0xffc98d, 3.2);
  sun.position.set(-12, 22, 12); sun.castShadow = renderer.shadowMap.enabled; sun.shadow.mapSize.set(1024,1024); scene.add(sun);
  const mat = (color, roughness=.8, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180,180),mat(alpine?0x344c43:0x102b38,.96));
  ground.rotation.x=-Math.PI/2; ground.position.y=-.12; ground.receiveShadow=true; scene.add(ground);
  const box = (w,h,d,m,x,y,z) => { const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m); o.position.set(x,y,z); o.castShadow=true; o.receiveShadow=true; scene.add(o); return o; };
  const cone = (r,h,m,x,y,z,segments=7) => { const o=new THREE.Mesh(new THREE.ConeGeometry(r,h,segments),m); o.position.set(x,y,z); o.castShadow=true; scene.add(o); return o; };
  const groups=[];
  if (alpine) {
    const rock=mat(0x536d78), snow=mat(0xe5edf0,.72), pine=mat(0x183e37), road=mat(0x252b30,.9), rail=mat(0x9aa8aa,.35,.65);
    for(let i=0;i<13;i++){ const x=(i-6)*8, z=-24-(i%3)*5, h=10+(i*7%13); cone(8,h,rock,x,h/2-1,z,5); cone(5.2,h*.45,snow,x,h*.77-1,z,5); }
    for(let i=0;i<65;i++){const x=((i*17)%90)-45,z=((i*23)%65)-38;if(z>-7&&z<9&&Math.abs(x)<8)continue;const h=2.5+(i%5)*.6;cone(1.1,h,pine,x,h/2,z,7);cone(.75,h*.72,pine,x,h*.93,z,7);}
    box(12,.18,90,road,0,.03,3);
    for(const side of [-1,1]){box(.22,.6,90,rail,side*6.2,.4,3);for(let z=-38;z<44;z+=5)box(.18,.8,.18,rail,side*6.2,.3,z);}
    const truck= new THREE.Group(); scene.add(truck); truck.position.set(0,0,8); groups.push({obj:truck,kind:'truck'});
    const cab=box(2.5,2.1,3.2,mat(0x243b52,.38,.35),0,1.35,1.6); truck.add(cab);
    const trailer=box(2.65,2.7,7.5,mat(0x7d2632,.48,.35),0,1.55,-4); truck.add(trailer);
    for(let z=-7.4;z<-.4;z+=.32){const rib= new THREE.Mesh(new THREE.BoxGeometry(.035,2.45,.035),mat(0x42131d,.55,.3));rib.position.set(1.34,1.55,z);truck.add(rib);}
    for(const x of [-1.25,1.25])for(const z of [-6,-1,2.3]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.25,20),mat(0x101419,.9));wheel.rotation.z=Math.PI/2;wheel.position.set(x,.5,z);truck.add(wheel);}
    const lamp= new THREE.PointLight(0xffdca0,4,12);lamp.position.set(0,1.1,4);truck.add(lamp);
    const flakes=new THREE.BufferGeometry(), count=450, positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*70;positions[i*3+1]=Math.random()*28;positions[i*3+2]=(Math.random()-.5)*70;}flakes.setAttribute('position',new THREE.BufferAttribute(positions,3));const points=new THREE.Points(flakes,new THREE.PointsMaterial({color:0xffffff,size:.09,transparent:true,opacity:.8}));scene.add(points);groups.push({obj:points,kind:'snow'});
  } else {
    const water=mat(0x174c60,.22,.62), dark=mat(0x152a3a,.5,.3), glass=mat(0x6c9eac,.24,.55), gold=mat(0xd5a66b,.32,.5);
    const sea=new THREE.Mesh(new THREE.PlaneGeometry(130,90,70,50),water);sea.rotation.x=-Math.PI/2;sea.position.set(0,-.05,-5);scene.add(sea);groups.push({obj:sea,kind:'water'});
    for(let i=0;i<42;i++){const x=(i%7-3)*5.5+(Math.random()-.5)*1.5,z=-25+Math.floor(i/7)*5.5,h=5+(i*13%19);box(3.8,h,3.8, i%5===0?mat(0x6e4350):dark,x,h/2,z);const windows=box(3.86,h*.72,.025,glass,x,h*.52,z+1.93);windows.material=glass;}
    // Recognisable stepped landmark tower.
    for(let i=0;i<7;i++){const w=3.5-i*.36,h=3.4,z=-13-i*2.7;box(w,h,w,gold,1,3+i*2.6,z);}
    for(let i=0;i<5;i++){const x=-18+i*9;box(.5,8,.5,dark,x,4,10);box(2,1.2,2,mat(0x8e3542),x,8.5,10);}
    const boat=box(3,.55,7,mat(0x111e2c,.35,.45),-5,.35,1);groups.push({obj:boat,kind:'boat'});
    for(let i=0;i<5;i++){const glow=new THREE.PointLight(0xffb76b,1.6,10);glow.position.set(-14+i*7,2,5);scene.add(glow);}
  }
  const resize=()=>{const r=host.getBoundingClientRect();if(!r.width||!r.height)return;camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);};
  const ro=new ResizeObserver(resize);ro.observe(host);resize();
  let raf=0,active=true,last=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick=(t)=>{if(!active)return;raf=requestAnimationFrame(tick);if(t-last<32)return;last=t;
    const time=t*.001;
    for(const g of groups){if(g.kind==='water'){const a=g.obj.geometry.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i);a.setZ(i,Math.sin(x*.22+time*1.1)*.11+Math.cos(y*.3+time)*.07);}a.needsUpdate=true;g.obj.geometry.computeVertexNormals();}
      if(g.kind==='snow'){const a=g.obj.geometry.attributes.position;for(let i=0;i<a.count;i++){let y=a.getY(i)-.035;if(y<0)y=28;a.setY(i,y);a.setX(i,a.getX(i)+Math.sin(time+i)*.001);}a.needsUpdate=true;}
      if(g.kind==='truck'&&!reduced)g.obj.position.x=Math.sin(time*.22)*.35;
      if(g.kind==='boat'&&!reduced){g.obj.position.x=-5+Math.sin(time*.18)*2;g.obj.position.z=1+Math.cos(time*.18)*1.2;}
    }
    if(!reduced){camera.position.x=(alpine?13:10)+Math.sin(time*.12)*.35;camera.lookAt(0,3,0);}
    renderer.render(scene,camera);
  };
  const onVisibility=()=>{if(document.hidden){cancelAnimationFrame(raf);}else if(active)raf=requestAnimationFrame(tick);};
  document.addEventListener('visibilitychange',onVisibility);raf=requestAnimationFrame(tick);
  return ()=>{active=false;cancelAnimationFrame(raf);ro.disconnect();document.removeEventListener('visibilitychange',onVisibility);for(const g of groups){g.obj.geometry?.dispose();}scene.traverse(o=>{o.geometry?.dispose();if(o.material){for(const v of (Array.isArray(o.material)?o.material:[o.material]))v.dispose();}});renderer.dispose();canvas.remove();};
}
