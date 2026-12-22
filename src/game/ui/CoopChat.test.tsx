// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { GameClient } from "../client/GameClient";
import { GameStore, RunOverlay, UiSnapshot } from "../client/GameStore";
import { createSave } from "../core/save";
import { CoopChatRun } from "./CoopChat";

vi.mock("@foxglove/wasm-bz2/wasm/module.wasm?url", () => ({ default: "" }));

afterEach(cleanup);

// A co-op run's HUD with the chat's box open, someone else in the party
function chatUi(overlay: RunOverlay, chatTyping: boolean): UiSnapshot {
    const store = new GameStore(createSave());
    const ui = store.getSnapshot();
    return {
        ...ui,
        overlay,
        chatOpen: true,
        chatTyping,
        coop: {
            ...ui.coop,
            chat: true,
            room: {
                code: "ABCDEFGH",
                name: "Room",
                open: false,
                hostId: "host",
                mapId: "lumbridge",
                endless: false,
                hard: false,
                started: true,
                members: [],
            },
        },
    };
}

function chatClient(draft = "") {
    return {
        closeChat: vi.fn(),
        setChatTyping: vi.fn(),
        sayChat: vi.fn(() => true),
        sayQuickChat: vi.fn(() => true),
        markChatRead: vi.fn(),
        chatDraft: draft,
    };
}

describe("co-op chat's box over a choice", () => {
    test("stays open while it's typed in, saying the choice is waiting", () => {
        const client = chatClient();
        render(
            <CoopChatRun ui={chatUi("levelUp", true)} client={client as unknown as GameClient} />,
        );
        expect(client.closeChat).not.toHaveBeenCalled();
        expect(screen.getByText(/choice is waiting/)).toBeTruthy();
    });

    test("shuts for a choice when it isn't being typed in, and for the menu even when it is", () => {
        const idle = chatClient();
        render(<CoopChatRun ui={chatUi("chest", false)} client={idle as unknown as GameClient} />);
        expect(idle.closeChat).toHaveBeenCalled();
        cleanup();
        const typing = chatClient();
        render(
            <CoopChatRun ui={chatUi("paused", true)} client={typing as unknown as GameClient} />,
        );
        expect(typing.closeChat).toHaveBeenCalled();
    });

    test("keeps what was typed when it shuts, and starts from it again", () => {
        const client = chatClient("half a mess");
        render(<CoopChatRun ui={chatUi("none", true)} client={client as unknown as GameClient} />);
        const box = screen.getByRole("textbox") as HTMLInputElement;
        expect(box.value).toBe("half a mess");
        fireEvent.change(box, { target: { value: "half a message" } });
        expect(client.chatDraft).toBe("half a message");
        fireEvent.submit(box.closest("form")!);
        expect(client.sayChat).toHaveBeenCalledWith("half a message");
        expect(client.chatDraft).toBe("");
    });

    test("tells the client when its box has the focus", () => {
        const client = chatClient();
        render(<CoopChatRun ui={chatUi("none", false)} client={client as unknown as GameClient} />);
        const box = screen.getByRole("textbox");
        fireEvent.focus(box);
        expect(client.setChatTyping).toHaveBeenLastCalledWith(true);
        fireEvent.blur(box);
        expect(client.setChatTyping).toHaveBeenLastCalledWith(false);
    });
});
