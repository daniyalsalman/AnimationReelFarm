// The person's own photo or logo in the 3D looks: a thick piece of board, cut out along the edge of the picture.
import * as THREE from 'three';
import { plain, skin } from './materials.js';
import { cutOut, solid } from './sticker.js';

const RIM = 0.045; // of the longest side
const DEPTH = 0.13;
const LAYERS = 16; // close enough together to look like one solid side

function texture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// One unit on its longest side, standing on y = 0.
export function standee(own, kind) {
  const board = own.light ? '#1B1238' : '#FFFFFF';
  const borders = [[RIM, board]];
  const picture = cutOut(own, borders);
  const long = Math.max(picture.width, picture.height);
  const [width, height] = [picture.width / long, picture.height / long];
  const shape = new THREE.PlaneGeometry(width, height);
  const sheet = (canvas) => {
    const material = plain('#ffffff');
    Object.assign(material, { map: texture(canvas), alphaTest: 0.5 });
    return Object.assign(skin(material, kind), { side: THREE.DoubleSide });
  };
  const side = sheet(cutOut({ image: solid(own.image, board) }, borders));
  const group = new THREE.Group();
  for (let i = 0; i <= LAYERS; i++) {
    const layer = new THREE.Mesh(shape, i === LAYERS ? sheet(picture) : side);
    layer.position.set(0, height / 2, (i / LAYERS) * DEPTH);
    layer.castShadow = i % LAYERS === 0;
    layer.receiveShadow = true;
    group.add(layer);
  }
  const outer = new THREE.Group();
  outer.add(group);
  outer.userData.height = height;
  return outer;
}
