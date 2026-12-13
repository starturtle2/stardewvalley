import * as T from "three";

export function farmPhoto(texture) {
  texture.colorSpace = T.SRGBColorSpace;
  // Crop equally above and below the landscape frame without stretching.
  const aspect = 16 / 9;
  texture.repeat.y = texture.image.width / texture.image.height / aspect;
  texture.offset.y = (1 - texture.repeat.y) / 2;
  const photo = new T.Mesh(new T.PlaneGeometry(10 * aspect, 10),
    new T.MeshBasicMaterial({map: texture, side: T.DoubleSide}));
  photo.name = "FarmPhoto";
  return photo;
}

// Both scenes use an unrotated, ground-level parent at the chicken's feet.
export function placePhoto(photo, camera, bearing, distance = 7) {
  photo.position.set(-distance * Math.sin(bearing), 5.8, -distance * Math.cos(bearing));
  camera.getWorldQuaternion(photo.quaternion);
  photo.updateMatrixWorld(true);
}
