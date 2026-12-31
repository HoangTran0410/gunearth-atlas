/**
 * The common kinds (regions/common.json) have no file in things/, so the atlas holds no size or colour for them.
 * These are rough stand-ins for drawing only: [width, depth, height] in metres, colour, shape.
 */
const trees = (list) => Object.fromEntries(list.map(([k, w, h, c, shape]) => [k, { size: [w, w, h], colors: ['#6d5138', c], shape }]));
const boxes = (list) => Object.fromEntries(list.map(([k, w, d, h, c]) => [k, { size: [w, d, h], colors: [c], shape: 'box' }]));
export const COMMON = {
  ...trees([
    ['tree', 6, 8, '#4f7d3a', 'round'], ['acacia', 8, 7, '#6f8441', 'flat'], ['arecaPalm', 3, 9, '#4d8a3e', 'palm'], ['banyan', 14, 11, '#3f6b33', 'round'],
    ['baobab', 9, 12, '#7b8a4a', 'flat'], ['birchTree', 5, 10, '#8aa84e', 'round'], ['cypress', 2, 11, '#35583a', 'cone'], ['datePalm', 6, 10, '#6c8a3f', 'palm'],
    ['eucalyptus', 6, 14, '#6e8f68', 'round'], ['flameTree', 9, 8, '#c94a2c', 'round'], ['frangipani', 4, 4, '#5f8c45', 'round'], ['ginkgo', 6, 10, '#d8b23a', 'round'],
    ['oliveTree', 5, 4, '#7d8a5c', 'round'], ['palm', 6, 9, '#4d8a3e', 'palm'], ['pine', 5, 11, '#3b6440', 'cone'], ['planeTree', 9, 11, '#6a8c3f', 'round'],
    ['sakura', 7, 6, '#e9a9bd', 'round'], ['snowSpruce', 4, 10, '#6f8a86', 'cone'],
    ['agave', 1.6, 1.2, '#6f9073', 'cone'], ['bamboo', 3, 7, '#789a43', 'round'], ['banana', 3, 3, '#58913b', 'palm'], ['bougainvillea', 2.5, 2.2, '#c23f86', 'round'],
    ['bush', 1.6, 1.2, '#4c7a3c', 'round'], ['fern', 1.4, 0.8, '#4d8444', 'round'], ['joshuaTree', 3, 6, '#77894b', 'flat'], ['saguaro', 1.2, 6, '#557a45', 'cone'],
    ['tallGrass', 1.2, 0.9, '#a3a05a', 'cone'], ['dryBush', 1.4, 0.9, '#8f7f55', 'round'], ['cactus', 0.9, 2.5, '#557a45', 'cone'], ['deadTree', 4, 6, '#7a6a55', 'flat'],
  ]),
  ...boxes([
    ['flower', 0.6, 0.6, 0.4, '#d9779a'], ['flowerBed', 2.5, 1, 0.4, '#c86c80'], ['hedge', 3, 0.7, 1.1, '#44703a'], ['lavender', 2, 1, 0.6, '#8a6fb8'], ['planter', 1.2, 0.6, 0.8, '#8a6a4c'],
    ['snowDrift', 2, 1.4, 0.5, '#e8eef2'], ['tulipBed', 2.5, 1, 0.5, '#d9503f'], ['rock', 1.4, 1.2, 0.8, '#8d8a83'],
    ['motorbike', 0.7, 1.9, 1.1, '#3f4a5a'], ['autoRickshaw', 1.4, 2.6, 1.8, '#e0b12c'], ['banhMiCart', 1.6, 0.9, 2, '#d8a23c'], ['streetFood', 2.2, 1.6, 2.2, '#c4513c'],
    ['hatStall', 1.8, 1, 1.8, '#d3b677'], ['bench', 1.8, 0.6, 0.9, '#8a6a4c'], ['bikeRack', 2, 0.6, 0.9, '#8c959c'], ['blueMailbox', 0.6, 0.6, 1.3, '#2f5ea8'],
    ['bollard', 0.3, 0.3, 0.9, '#555a5e'], ['buffaloCart', 1.8, 3.2, 1.6, '#7a5c3e'], ['busShelter', 4, 1.5, 2.6, '#5d7686'], ['cafeTable', 1.6, 1.6, 2.2, '#c8553d'],
    ['festivalFlag', 0.8, 0.2, 5, '#d8432f'], ['fountain', 3, 3, 1.8, '#9fb6bd'], ['hydrant', 0.4, 0.4, 0.8, '#c8372d'], ['incenseAltar', 0.9, 0.7, 1.3, '#9c3b2b'],
    ['lanterns', 3, 0.4, 3, '#d9402e'], ['mailbox', 0.5, 0.5, 1.2, '#b8382c'], ['morrisColumn', 1.2, 1.2, 4, '#2f5a46'], ['newsKiosk', 2.4, 2, 2.8, '#3f6a55'],
    ['phoneBox', 1, 1, 2.5, '#c02f28'], ['pillarBox', 0.6, 0.6, 1.5, '#c02f28'], ['schoolBusStop', 0.6, 0.6, 2.6, '#e3b31e'], ['spiceStall', 2, 1.2, 2, '#c97a2a'],
    ['spiritHouse', 0.8, 0.8, 1.8, '#d9a53a'], ['stoneLantern', 0.7, 0.7, 1.6, '#98968c'], ['streetLight', 0.25, 0.25, 6, '#59626a'], ['streetSign', 0.6, 0.15, 2.8, '#2e6b8f'],
    ['tangledPole', 0.35, 0.35, 8, '#77746c'], ['utilityPole', 0.3, 0.3, 9, '#6e5a44'], ['trashCan', 0.6, 0.6, 1, '#4f6a52'], ['vending', 1.1, 0.8, 1.9, '#d24a3d'],
    ['waterTank', 1.4, 1.4, 1.6, '#3d7ab5'], ['wheelieBin', 0.7, 0.8, 1.1, '#3f5a46'],
    ['haybale', 1.4, 1.2, 1.2, '#cdb05a'], ['picnicTable', 1.8, 1.5, 0.8, '#8a6a4c'], ['satelliteDish', 1, 0.6, 1.2, '#c9cdd0'], ['strawStack', 2, 2, 2, '#c8ab55'],
    ['waterJar', 0.9, 0.9, 1, '#8f5a3c'], ['well', 1.6, 1.6, 1.4, '#8d877b'], ['woodPile', 2, 0.8, 1, '#80603f'],
    ['cornStalks', 1, 1, 2, '#9aa446'], ['ricePaddy', 3, 3, 0.4, '#8fbb4e'], ['sunflower', 1, 1, 1.8, '#e2b422'], ['teaBush', 1.4, 0.8, 0.8, '#3f7040'],
    ['vineRow', 4, 0.6, 1.5, '#5b7d3a'], ['wheat', 2, 2, 0.8, '#d3b65a'],
  ]),
};
export const sizeOf = (kind, things) => things.get(kind) ?? COMMON[kind] ?? { size: [1, 1, 1], colors: ['#9a9488'], shape: 'box' };
