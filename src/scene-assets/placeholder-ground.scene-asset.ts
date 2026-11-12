import { CircleGeometry, Mesh, MeshStandardMaterial } from '@iwsdk/core';

/**
 * 場所の風景（#9、#10）を作るまでの仮の地面。空と光と霧の変化が見えるよう、
 * 遠くまで続く平らな円にする。原点が中心で、上面が y = 0
 */
const ground = new Mesh(
  new CircleGeometry(80, 48),
  new MeshStandardMaterial({ color: 0x4f5a45, roughness: 0.95, metalness: 0 }),
);
ground.rotation.x = -Math.PI / 2;
ground.name = 'PlaceholderGround';
ground.receiveShadow = false;
ground.castShadow = false;

export default ground;
