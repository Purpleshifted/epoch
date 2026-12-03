import { assert } from './utils.js';
import * as model from './model.js';
import { compile } from './compiler.js';

export class AudioView
{
    constructor(model)
    {
        this.model = model;
        model.addView(this);

        // Web Audio context
        this.audioCtx = null;

        // Background audio thread
        this.audioWorklet = null;

        // Latest compiled unit
        this.unit = null;
    }

    /** compile(), and on an iPhone the function asked for in small pieces (splitunit.js; `?ncsplit=0` / `1` on the page
     *  forces either, for comparing). Any other device's unit is as it was. */
    compileUnit(state)
    {
        const unit = compile(state);
        let split = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        try
        {
            const q = new URLSearchParams(window.parent.location.search).get('ncsplit');
            if (q === '0' || q === '1') split = q === '1';
        }
        catch (e) { /* another origin's page: the device decides */ }
        if (split) unit.split = true;
        return unit;
    }

    /** Update the audio view */
    update(state, action)
    {
        // These actions are ignored by the audio view
        if (action instanceof model.MoveNodes ||
            action instanceof model.SetNodeName ||
            action instanceof model.SetCurStep ||
            action instanceof model.SetPattern ||
            action instanceof model.SendSamples ||
            action instanceof model.ClockPulse)
        {
            return;
        }

        if (action instanceof model.Play)
        {
            this.playAudio(state);
            return;
        }

        if (action instanceof model.Stop)
        {
            this.stopAudio();
            return;
        }

        if (action instanceof model.SetParam)
        {
            this.send({
                type: 'SET_PARAM',
                nodeId: action.nodeId,
                paramName: action.paramName,
                value: action.value
            });

            return;
        }

        if (action instanceof model.SetSequence)
        {
            this.send({
                type: 'SET_SEQUENCE',
                nodeId: action.nodeId,
                pitches: action.pitches,
                gates: action.gates
            });

            return;
        }

        if (action instanceof model.SetPatternData)
        {
            this.send({
                type: 'SET_PATTERN_DATA',
                nodeId: action.nodeId,
                patIdx: action.patIdx,
                grid: state.nodes[action.nodeId].patterns[action.patIdx]
            });

            return;
        }

        if (action instanceof model.ToggleCell)
        {
            this.send({
                type: 'SET_CELL',
                nodeId: action.nodeId,
                patIdx: action.patIdx,
                stepIdx: action.stepIdx,
                rowIdx: action.rowIdx,
                value: action.value
            });

            return;
        }

        if (action instanceof model.QueuePattern)
        {
            let node = state.nodes[action.nodeId];

            this.send({
                type: 'QUEUE_PATTERN',
                nodeId: action.nodeId,
                patIdx: action.patIdx,
                patData: node.patterns[action.patIdx]
            });

            return;
        }

        // TODO: use this for ExtendPattern, ShrinkPattern as well
        if (action instanceof model.SetScale)
        {
            this.send({
                type: 'SET_STATE',
                nodeId: action.nodeId,
                state: state.nodes[action.nodeId]
            });

            return;
        }

        if (action instanceof model.NoteOn)
        {
            this.send({
                type: 'NOTE_ON',
                nodeId: action.nodeId,
                noteNo: action.noteNo,
                velocity: action.velocity
            });

            return;
        }

        // Log only occasionally to reduce console spam
        if (!window._lastRecompileLog || Date.now() - window._lastRecompileLog > 5000) {
          console.log('recompile unit');
          window._lastRecompileLog = Date.now();
        }

        // Compile a new unit from the project state
        this.unit = this.compileUnit(state);

        this.send({
            type: 'NEW_UNIT',
            unit: this.unit
        });
    }

    /**
     * Start audio playback
     */
    async playAudio(state)
    {
        // 이미 초기화된 상태에서 다시 호출될 수 있으므로
        // 두 번째 호출은 무시하고 조용히 반환
        if (this.audioCtx)
            return;

        // out=parent (the personal view's hidden patch): the parent's engine renders at "playback" latency; the patch at
        // "interactive" had a quarter of its buffer (5.8 ms callbacks against 23 ms) and was the first sound to drop out
        // on a busy phone (the artist, 2026-12-01: "소리 먼저 멈추고 그다음 비주얼") — and came out ~20 ms before
        // the engine's own voices. The editor (no out=parent) keeps its low latency.
        const outParent = new URL(location.href).searchParams.get('out') === 'parent';
        // ONE CONTEXT WITH THE PAGE (the artist, 2026-12-01: "모바일에서 ncft 자체 서버에 들어가서 소리 조작을 할 때는
        // 그런 일 안 생기잖아?"): the personal view's engine offers its own AudioContext (window.__ncHostContext, at
        // 44.1 kHz as this DSP needs); the patch then plays inside it — no second context, no MediaStream between two
        // (on an iPhone a known source of crackle whenever either side is late). Without one, its own context as before.
        let host = null;
        if (outParent) {
            try { host = window.parent && window.parent !== window && window.parent.__ncHostContext ? window.parent.__ncHostContext() : null; } catch (e) { host = null; }
        }
        // relative to this module, so the embed works wherever NoiseCraft is mounted (/noisecraft/public/… in epoch)
        const moduleUrl = new URL('audioworklet.js', import.meta.url).href;
        this.sharedCtx = false;
        if (host && host.sampleRate === 44100 && host.state !== 'closed') {
            // (held at once: a second play while this one waits returns above)
            this.audioCtx = host;
            try {
                // (the same module URL in the same context is loaded once; the node is made with the page's context —
                // if any of it is refused, e.g. by a browser's cross-frame checks, the patch takes its own context below)
                await host.audioWorklet.addModule(moduleUrl);
                this.audioWorklet = new AudioWorkletNode(host, 'sample-generator', { outputChannelCount: [2] });
                this.sharedCtx = true;
            } catch (e) {
                console.warn('[NoiseCraft] the page\'s context refused, playing in its own', e);
                this.audioWorklet = null;
                this.audioCtx = null;
            }
        }
        if (!this.sharedCtx) {
            // ITS OWN CONTEXT AT "interactive" AGAIN, the stream path included (the artist, 2026-12-02, on the laptop:
            // a crackle "며칠전까진 없던 일" — her A/B of old deployments: clean up to 46493e2, crackling from 49e9666,
            // which set "playback" here for out=parent). With "playback" the patch hands the MediaStream into the engine's
            // context in large chunks (about 4× the buffer), and that bridge underruns whenever either side is late; at
            // "interactive", as before, it is fed in small chunks. The phone plays inside the engine's one context
            // (shareNoiseCraftContext) and does not reach this line unless that is refused.
            this.audioCtx = new AudioContext({
                latencyHint: 'interactive',
                sampleRate: 44100
            });

            // This seems to be necessary for Safari
            this.audioCtx.resume();

            await this.audioCtx.audioWorklet.addModule(moduleUrl);

            this.audioWorklet = new AudioWorkletNode(
                this.audioCtx,
                'sample-generator',
                { outputChannelCount: [2] }
            );
        }

        // Callback to receive messages from the audioworklet
        this.audioWorklet.port.onmessage = this.onmessage.bind(this);

        this.audioWorklet.connect(this.audioCtx.destination);

        // Compile a new unit from the project state
        this.unit = this.compileUnit(state);

        this.send({
            type: 'NEW_UNIT',
            unit: this.unit
        });
    }

    /**
     * Stop audio playback
     */
    stopAudio()
    {
        // 이미 정지된 상태에서 한 번 더 호출될 수 있으므로
        // 방어적으로 null 체크 후 정리
        if (this.audioWorklet)
        {
            // (its processor is told to end: in a context that lives on — sharedCtx — it would otherwise keep computing)
            try { this.audioWorklet.port.postMessage({ type: '__dispose' }); } catch (e) {}
            this.audioWorklet.disconnect();
            this.audioWorklet = null;
        }

        if (this.audioCtx)
        {
            // (a context shared with the page is the page's: only the patch's node leaves it)
            if (!this.sharedCtx) this.audioCtx.close();
            this.audioCtx = null;
            this.sharedCtx = false;
        }
    }

    /**
     * Send a message to the audio thread (audio worket)
     */
    send(msg)
    {
        assert (msg instanceof Object);

        if (!this.audioWorklet)
            return;

        this.audioWorklet.port.postMessage(msg);
    }

    /**
     * Receive a message from the audio thread (audio worklet)
     */
    onmessage(event)
    {
        // If playback is stopped, ignore any remaining
        // messages from the audio thread
        if (!this.audioCtx)
            return;

        let msg = event.data;

        switch (msg.type)
        {
            case 'SET_CUR_STEP':
            this.model.update(new model.SetCurStep(msg.nodeId, msg.stepIdx));
            break;

            case 'SET_PATTERN':
            this.model.update(new model.SetPattern(msg.nodeId, msg.patIdx));
            break;

            case 'SEND_SAMPLES':
            this.model.update(new model.SendSamples(msg.nodeId, msg.samples));
            break;

            case 'CLOCK_PULSE':
            this.model.update(new model.ClockPulse(msg.nodeId, msg.time));
            break;
        }
    }
}
