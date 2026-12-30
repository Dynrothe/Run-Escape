import { Camera } from "../../mapviewer/Camera";
import { RS_TO_RADIANS } from "../../rs/MathConstants";

export const MIN_CAMERA_DISTANCE = 10;
export const MAX_CAMERA_DISTANCE = 44;

// How far along the ground the camera is from what it looks at, in tiles
export function getGroundReach(pitch: number, distance: number): number {
    return Math.abs(Math.cos(pitch * RS_TO_RADIANS)) * distance;
}

// The spot on a level plane that's at a point of the screen, x and y from -1 to 1 with y up, as the
// camera last drew it. level is in tiles with up negative, and so are the spot's x and y with y
// north. Undefined where the plane's behind the camera.
export function castToLevel(
    camera: Camera,
    x: number,
    y: number,
    level: number,
): { x: number; y: number } | undefined {
    const { projectionMatrix: projection, cameraMatrix: turned, pos } = camera;
    const right = x / projection[0];
    const up = y / projection[5];
    // The way through it in the camera's own space, where it looks down -z, turned to the world's
    const along = (row: number) => turned[row] * right + turned[row + 4] * up - turned[row + 8];
    const reach = (level - pos[1]) / along(1);
    return reach > 0 && Number.isFinite(reach)
        ? { x: pos[0] + along(0) * reach, y: pos[2] + along(2) * reach }
        : undefined;
}

// A fixed top-down camera that keeps a target point in the middle of the screen.
export class CameraRig {
    // RS angle units (2048 per turn): pitch -512 looks straight down, yaw 0 faces north
    pitch = -400;
    yaw = 0;
    fov = 45;
    // Tiles from the camera to the target
    distance = 22;
    setDistance(distance: number): void {
        this.distance = Math.min(Math.max(distance, MIN_CAMERA_DISTANCE), MAX_CAMERA_DISTANCE);
    }

    zoom(steps: number): void {
        this.setDistance(this.distance * Math.pow(1.1, steps));
    }

    // x/z in world tiles, y in world tiles with up negative.
    apply(camera: Camera, targetX: number, targetY: number, targetZ: number): void {
        // The camera looks down -z in its own space; Camera.update turns that by
        // yaw - 1024 around y after a half turn roll and the pitch.
        const pitch = this.pitch * RS_TO_RADIANS;
        const yaw = (this.yaw - 1024) * RS_TO_RADIANS;
        const forwardX = -Math.cos(pitch) * Math.sin(yaw);
        const forwardY = -Math.sin(pitch);
        const forwardZ = -Math.cos(pitch) * Math.cos(yaw);

        const posX = targetX - forwardX * this.distance;
        const posY = targetY - forwardY * this.distance;
        const posZ = targetZ - forwardZ * this.distance;

        const moved = camera.pos[0] !== posX || camera.pos[1] !== posY || camera.pos[2] !== posZ;
        camera.pos[0] = posX;
        camera.pos[1] = posY;
        camera.pos[2] = posZ;
        camera.pitch = this.pitch;
        camera.yaw = this.yaw;
        camera.fov = this.fov;
        if (moved) {
            camera.updated = true;
            camera.updatedPosition = true;
        }
    }
}
