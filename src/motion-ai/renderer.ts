import type { MotionProject, MotionScene } from './types';

export function dimensions(aspect: MotionProject['aspectRatio'], resolution = 1080) {
  if (aspect === '9:16') return { width: resolution, height: Math.round(resolution * 16 / 9) };
  if (aspect === '1:1') return { width: resolution, height: resolution };
  if (aspect === '4:5') return { width: resolution, height: Math.round(resolution * 5 / 4) };
  return { width: Math.round(resolution * 16 / 9), height: resolution };
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 3;
const canvasColor = (value: string, fallback: string) => /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(value?.trim?.() || '') ? value : fallback;

function activeScene(project: MotionProject, frame: number) {
  return project.scenes.find((scene) => frame >= scene.startFrame && frame <= scene.endFrame) ?? project.scenes[project.scenes.length - 1];
}

export function drawMotionProject(context: CanvasRenderingContext2D, project: MotionProject, frame: number, reference: CanvasImageSource | null = null) {
  const { width, height } = context.canvas;
  const scene = activeScene(project, frame);
  const local = clamp((frame - scene.startFrame) / Math.max(1, scene.endFrame - scene.startFrame));
  const enter = ease(local * 3.2);
  context.clearRect(0, 0, width, height);
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, canvasColor(scene.background, '#0b1117'));
  gradient.addColorStop(1, '#06090d');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  if (reference) {
    context.save(); context.globalAlpha = .22;
    context.drawImage(reference, 0, 0, width, height);
    context.restore();
  }
  drawSceneGraphic(context, scene, local, width, height);
  const offsetX = scene.motion === 'pan' || scene.motion === 'slide' ? (1 - enter) * width * .35 : 0;
  const scale = scene.motion === 'push' || scene.motion === 'scale' || scene.motion === 'zoom' ? .65 + enter * .35 : 1;
  context.save(); context.translate(width / 2 + offsetX, height / 2); context.scale(scale, scale);
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.font = `900 ${Math.round(width * (scene.text.length > 28 ? .065 : .1) * scene.emphasis)}px Arial`;
  const textWidth = Math.min(width * .84, context.measureText(scene.text).width + width * .08);
  context.fillStyle = scene.accent;
  context.fillRect(-textWidth / 2, -width * .07, textWidth * (scene.motion === 'wipe' ? enter : 1), width * .14);
  context.fillStyle = '#f7f5ef'; context.fillText(scene.text.toUpperCase(), 0, 0, width * .82);
  context.font = `500 ${Math.round(width * .026)}px Arial`; context.fillStyle = 'rgba(247,245,239,.72)';
  context.fillText(scene.subtitle, 0, width * .11, width * .72); context.restore();
  context.fillStyle = 'rgba(255,255,255,.55)'; context.font = `600 ${Math.round(width * .016)}px Arial`;
  context.fillText(`MOTIONFORGE AI / ${project.style.toUpperCase()}`, width * .04, height * .95);
}

function drawSceneGraphic(context: CanvasRenderingContext2D, scene: MotionScene, progress: number, width: number, height: number) {
  context.save(); context.strokeStyle = canvasColor(scene.accent, '#61dfd1'); context.fillStyle = canvasColor(scene.accent, '#61dfd1'); context.globalAlpha = .35; context.lineWidth = width * .005;
  if (scene.type === 'map') {
    context.globalAlpha = .5; context.lineWidth = width * .003;
    for (let row = 0; row < 6; row += 1) { context.beginPath(); for (let col = 0; col < 9; col += 1) { const x = width * (.06 + col * .115); const y = height * (.18 + row * .125) + Math.sin(col * 1.7 + row) * height * .018; col ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); }
    const raw = scene.geoPoints?.length ? scene.geoPoints.map((place) => [(place.longitude + 180) / 360, (90 - place.latitude) / 180, place.name] as const) : [[.14,.72,'Origin'],[.34,.42,'Stop'],[.58,.62,'Stop'],[.82,.27,'Destination']] as const;
    const minX = Math.min(...raw.map((point) => point[0])); const maxX = Math.max(...raw.map((point) => point[0])); const minY = Math.min(...raw.map((point) => point[1])); const maxY = Math.max(...raw.map((point) => point[1]));
    const points = raw.map(([x, y, name]) => [raw.length > 1 ? .16 + (x - minX) / Math.max(.03, maxX - minX) * .68 : .5, raw.length > 1 ? .24 + (y - minY) / Math.max(.03, maxY - minY) * .52 : .5, name] as const);
    context.globalAlpha = .95; context.lineWidth = width * .009; context.beginPath();
    points.forEach(([x,y], index) => { const px = x * width; const py = y * height; if (!index) context.moveTo(px, py); else if (progress >= index / Math.max(1, points.length)) context.lineTo(px, py); }); context.stroke();
    points.forEach(([x,y,name], index) => { if (progress >= index / Math.max(1, points.length)) { context.beginPath(); context.arc(x * width, y * height, width * .015, 0, Math.PI * 2); context.fill(); context.globalAlpha = .85; context.font = `600 ${Math.round(width * .018)}px Arial`; context.fillText(name, x * width, y * height - width * .025); } });
  } else if (scene.type === 'zoom') {
    const destination = scene.geoPoints?.[scene.geoPoints.length - 1]; const zoom = .65 + progress * 4.5;
    context.translate(width / 2, height / 2); context.scale(zoom, zoom); context.globalAlpha = .45;
    const spacing = width * .09; for (let line = -8; line <= 8; line += 1) { context.beginPath(); context.moveTo(line * spacing, -height); context.lineTo(line * spacing + Math.sin(line) * width * .03, height); context.stroke(); context.beginPath(); context.moveTo(-width, line * spacing); context.lineTo(width, line * spacing + Math.cos(line) * height * .025); context.stroke(); }
    context.globalAlpha = .9; context.lineWidth = width * .007 / zoom; for (let ring = 1; ring <= 3; ring += 1) { context.beginPath(); context.arc(0, 0, width * (.035 + ring * .035), 0, Math.PI * 2); context.stroke(); }
    context.beginPath(); context.moveTo(-width * .13, 0); context.lineTo(width * .13, 0); context.moveTo(0, -width * .13); context.lineTo(0, width * .13); context.stroke();
    context.scale(1 / zoom, 1 / zoom); context.globalAlpha = .8; context.textAlign = 'center'; context.font = `600 ${Math.round(width * .018)}px Arial`; context.fillText(destination ? `${destination.latitude.toFixed(3)}°, ${destination.longitude.toFixed(3)}°` : 'TARGET LOCATION', 0, height * .31);
  } else if (scene.type === 'chart' || scene.type === 'metric') {
    for (let index = 0; index < 5; index += 1) context.fillRect(width * (.12 + index * .16), height * .72 - height * (.12 + index * .06) * progress, width * .09, height * (.12 + index * .06) * progress);
    if (scene.type === 'chart') { context.globalAlpha = .9; context.beginPath(); for (let index = 0; index < 5; index += 1) { const x = width * (.165 + index * .16); const y = height * (.68 - index * .055 * progress); index ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); }
  } else if (scene.type === 'product') {
    context.translate(width / 2, height / 2); context.rotate((1 - progress) * -.18); context.globalAlpha = .72;
    const cardWidth = width * .42; const cardHeight = height * .42; context.fillRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight); context.globalCompositeOperation = 'destination-out'; context.fillRect(-cardWidth * .43, -cardHeight * .4, cardWidth * .86, cardHeight * .8);
  } else if (scene.type === 'image') {
    context.translate(width / 2, height * .42); context.globalAlpha = .75 + progress * .2;
    context.beginPath(); context.arc(0, -width * .09, width * .095, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.moveTo(-width * .2, height * .23); context.quadraticCurveTo(-width * .18, width * .02, 0, width * .015); context.quadraticCurveTo(width * .18, width * .02, width * .2, height * .23); context.closePath(); context.fill();
    context.globalCompositeOperation = 'destination-out'; context.beginPath(); context.arc(0, -width * .09, width * .075, 0, Math.PI * 2); context.fill();
  } else if (scene.type === 'logo') {
    context.translate(width / 2, height / 2); context.rotate((1 - progress) * Math.PI * .35); context.globalAlpha = .85;
    const radius = width * (.1 + progress * .1); context.beginPath();
    for (let point = 0; point < 8; point += 1) { const angle = point / 8 * Math.PI * 2; const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius; point ? context.lineTo(x, y) : context.moveTo(x, y); } context.closePath(); context.stroke();
    context.beginPath(); context.arc(0, 0, radius * .48, 0, Math.PI * 2); context.fill();
  } else if (scene.type === 'split') {
    context.fillRect(0, 0, width * progress, height); context.strokeStyle = '#fff'; context.beginPath(); context.moveTo(width * progress, 0); context.lineTo(width * progress, height); context.stroke();
  } else {
    context.translate(width / 2, height / 2); context.rotate(progress * Math.PI * .5);
    context.strokeRect(-width * .22, -width * .22, width * .44, width * .44);
    context.beginPath(); context.arc(0, 0, width * (.12 + progress * .18), 0, Math.PI * 2); context.stroke();
  }
  context.restore();
}
