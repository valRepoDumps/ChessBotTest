import { WebSocketServer } from 'ws';
import { decodeMessage } from './api/common/RequestUtils.ts';
import { state, dispatchPush, failAllPending, notifyConnection } from './state.ts';

export function setupWebSocket(): WebSocketServer {
    const wss = new WebSocketServer({ port: state.PORT, host: '127.0.0.1' });

    wss.on('connection', (ws) => {
        const previous = state.client;
        state.client = ws;
        if (previous) {                                  // one backend at a time
            failAllPending('replaced by a new connection');
            previous.close();
        }
        notifyConnection(true);

        ws.on('message', (raw) => {
            console.log('raw from backend:', raw.toString());
            const decoded = decodeMessage(raw.toString());   // null for bad JSON or non-replies
            if (!decoded) return;

            const waiting = decoded.id !== undefined ? state.pending.get(decoded.id) : undefined;
            if (decoded.id !== undefined && waiting) {       // a reply to one of our requests
                clearTimeout(waiting.timer);
                state.pending.delete(decoded.id);
                waiting.resolve(decoded.body);
                return;
            }
            dispatchPush(decoded.body);                      // something the backend sent on its own
        });

        ws.on('error', (e) => console.error('WebSocket error:', e));

        ws.on('close', () => {
            if (state.client !== ws) return;                 // an old socket closing after replacement
            state.client = null;
            failAllPending('disconnected');
            notifyConnection(false);
        });
    });

    return wss;
}