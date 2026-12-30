import type { PiecePlace } from "../core/house";
import { TAP_SLOP } from "./GameTouch";
import type { HouseBuilder } from "./HouseBuilder";

// The mouse and fingers on the house while it's being furnished. A mouse carries the piece in hand:
// a click puts it down, and a drag stretches out what's laid by the tile. A finger pushes it about
// from wherever it's put, so that it isn't under the finger, or taps where it's to go; the buttons
// on screen put it down. With nothing in hand, either picks what's pressed, and the mouse can drag
// it straight to where it's to go.

type Spot = { x: number; y: number };

export type HousePointerActions = {
    // A spot on screen on the ground, or on a level so many tiles over it, in world tiles
    cast: (clientX: number, clientY: number, height: number) => Spot | undefined;
    place: () => void;
    drop: () => void;
    // Something's moved or been picked
    changed: () => void;
};

export class HousePointer {
    private press?: {
        id: number;
        x: number;
        y: number;
        from?: Spot;
        moved: boolean;
        // The piece the mouse went down on, and whether it's being dragged
        on?: PiecePlace;
        dragging?: boolean;
    };
    // Where the mouse is, and the ground that was under it
    private mouse?: { x: number; y: number; over?: Spot };

    constructor(
        private readonly canvas: HTMLElement,
        private readonly builder: HouseBuilder,
        private readonly actions: HousePointerActions,
    ) {
        canvas.addEventListener("pointerdown", this.onDown);
        canvas.addEventListener("pointermove", this.onMove);
        canvas.addEventListener("pointerup", this.onUp);
        canvas.addEventListener("pointercancel", this.onCancel);
        canvas.addEventListener("contextmenu", this.onMenu);
        // A finger's drags aren't the page's
        canvas.style.touchAction = "none";
    }

    dispose(): void {
        const { canvas } = this;
        canvas.removeEventListener("pointerdown", this.onDown);
        canvas.removeEventListener("pointermove", this.onMove);
        canvas.removeEventListener("pointerup", this.onUp);
        canvas.removeEventListener("pointercancel", this.onCancel);
        canvas.removeEventListener("contextmenu", this.onMenu);
        canvas.style.touchAction = "";
        canvas.style.cursor = "";
    }

    // Keeps the piece under a mouse that's still as the view moves
    update(): void {
        const { mouse, builder, press } = this;
        if (!mouse || !builder.hand || builder.hand.pinned || !builder.byPointer) {
            return;
        }
        if (press?.dragging) {
            return;
        }
        const over = this.actions.cast(mouse.x, mouse.y, 0);
        const last = mouse.over;
        if (over && (!last || Math.hypot(over.x - last.x, over.y - last.y) > 0.02)) {
            this.carry(mouse.x, mouse.y);
        }
    }

    // A tap or a click with nothing in hand
    pick(clientX: number, clientY: number): void {
        this.builder.pickAt((height) => this.actions.cast(clientX, clientY, height));
        this.actions.changed();
    }

    private findPiece(clientX: number, clientY: number): PiecePlace | undefined {
        return this.builder.findPiece((height) => this.actions.cast(clientX, clientY, height));
    }

    private carry(clientX: number, clientY: number): void {
        const over = this.actions.cast(clientX, clientY, 0);
        this.mouse = { x: clientX, y: clientY, over };
        if (!over) {
            return;
        }
        this.builder.byPointer = true;
        const from = this.press?.moved ? this.press.from : undefined;
        if (!from || !this.builder.stretch(from.x, from.y, over.x, over.y)) {
            this.builder.pointAt(over.x, over.y);
        }
        this.actions.changed();
    }

    private onDown = (e: PointerEvent) => {
        if (this.press || e.button !== 0) {
            return;
        }
        this.canvas.setPointerCapture?.(e.pointerId);
        const from = this.actions.cast(e.clientX, e.clientY, 0);
        this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, from, moved: false };
        if (e.pointerType !== "mouse") {
            return;
        }
        if (this.builder.hand) {
            this.builder.hand.pinned = false;
            this.carry(e.clientX, e.clientY);
        } else {
            this.press.on = this.findPiece(e.clientX, e.clientY);
        }
    };

    private onMove = (e: PointerEvent) => {
        const { press, builder } = this;
        const held = press?.id === e.pointerId;
        if (held && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) {
            press.moved = true;
        }
        const isMouse = e.pointerType === "mouse";
        if (!builder.hand && isMouse) {
            if (!press) {
                // What can be dragged says so
                const over = this.findPiece(e.clientX, e.clientY);
                this.canvas.style.cursor = over ? "grab" : "";
            } else if (held && press.moved && press.on && !press.dragging) {
                press.dragging = builder.grab(press.on);
                this.canvas.style.cursor = "grabbing";
            }
        }
        if (!builder.hand) {
            return;
        }
        if (isMouse && !press?.dragging) {
            if (!builder.hand.pinned) {
                this.carry(e.clientX, e.clientY);
            }
        } else if (held && press.moved) {
            const over = this.actions.cast(e.clientX, e.clientY, 0);
            // By the same camera at both ends, as it follows the piece
            const last = this.actions.cast(press.x, press.y, 0);
            if (over && last) {
                builder.drag(over.x - last.x, over.y - last.y);
                this.actions.changed();
            }
            press.x = e.clientX;
            press.y = e.clientY;
        }
    };

    private onUp = (e: PointerEvent) => {
        const { press, builder } = this;
        if (press?.id !== e.pointerId) {
            return;
        }
        if (press.dragging) {
            this.press = undefined;
            this.canvas.style.cursor = "";
            this.mouse = { x: e.clientX, y: e.clientY };
            if (builder.hand) {
                // Where it cannot go it stays in hand, and follows the mouse from there
                this.actions.place();
            }
        } else if (!builder.hand) {
            this.press = undefined;
            if (!press.moved) {
                this.pick(e.clientX, e.clientY);
            }
        } else if (e.pointerType === "mouse") {
            this.carry(e.clientX, e.clientY);
            this.press = undefined;
            this.actions.place();
        } else {
            this.press = undefined;
            const over = this.actions.cast(e.clientX, e.clientY, 0);
            if (!press.moved && over) {
                builder.pointAt(over.x, over.y);
                this.actions.changed();
            }
        }
    };

    private onCancel = (e: PointerEvent) => {
        if (this.press?.id === e.pointerId) {
            this.press = undefined;
            this.canvas.style.cursor = "";
        }
    };

    private onMenu = (e: Event) => {
        e.preventDefault();
        if (this.builder.hand) {
            this.press = undefined;
            this.actions.drop();
        }
    };
}
