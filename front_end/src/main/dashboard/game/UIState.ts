
import { error } from "node:console";
import { parseFen, START_FEN } from "../../common/fenUtils";
import { ChessgameView, NO_HIGHLIGHTS, NOT_SELECTED } from "../../views/ChessgameView";
import { InterfaceView } from "../../views/InterfaceView";
import { PanelName, NO_PANEL_NAME } from "../panels/Panel";

export class UIState {
    chessgameView: ChessgameView;
    interfaceView: InterfaceView = {
        msg: '',
        connected: false,
        currentPanel: NO_PANEL_NAME
    }

    selectToken: number = 0;
    //invalidate inflight calls that reads. 
    //allow run, but dont display result. 

    isBusy: boolean = false;
    //invalidate inflight calls that change board
    //not allowing them to run

    private listeners = new Set<() => void>();
    //object to recevie update when push. 

    constructor(start_fen: string){
        const tmpGame = parseFen(start_fen);
        if (tmpGame === null){
            throw error("Cannot parse initial fen! This shouldnt happen!");
        }

        this.chessgameView = {
            chessgame: tmpGame,
            highlights: [],
            selected: NOT_SELECTED
        }
    }

    clearSelection() {
        this.selectToken++;

        this.chessgameView.selected = NOT_SELECTED;
        this.chessgameView.highlights = NO_HIGHLIGHTS;
    }

    applyFen(fen: string){
        const tmpGame = parseFen(fen);
        if (tmpGame === null){
            throw error("Cannot parse initial fen! This shouldnt happen!");
        }
        this.chessgameView.chessgame = tmpGame;
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);   // call to unsubscribe
    }

    push = (): void => {
        for (const listener of this.listeners) {
            try {
                listener();
            } catch (e) {
                console.error("UI listener failed:", e);
            }
        }
    };

    async runBusy<T>(label: string, 
        fn: () => Promise<T>): Promise<T | null> {

        if (this.isBusy) return null;

        this.isBusy = true;

        if (label) this.interfaceView.msg = label;

        this.push();

        try {
            return await fn();
        } finally {
            this.isBusy = false;
            if (label && this.interfaceView.msg === label) {
                this.interfaceView.msg = '';   // only clear our own label
            }
            this.push();
        }
    }
}