import React, { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, Modality, type LiveServerMessage, type LiveSession } from '@google/genai';
import { ConversationState, type TranscriptEntry } from './types';
import { decodeAudioData, createBlob, decode } from './utils/audioUtils';
import Controls from './components/Controls';
import Waveform from './components/Waveform';

const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

const App: React.FC = () => {
    const [state, setState] = useState<ConversationState>(ConversationState.IDLE);
    const [isPaused, setIsPaused] = useState(false);
    const [isAiSpeaking, setIsAiSpeaking] = useState(false);
    const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);

    const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
    const inputAudioContextRef = useRef<AudioContext | null>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const outputSourcesRef = useRef(new Set<AudioBufferSourceNode>());
    const nextStartTimeRef = useRef(0);
    const currentInputTranscriptionRef = useRef('');
    const currentOutputTranscriptionRef = useRef('');

    const cleanUp = useCallback(() => {
        setIsAiSpeaking(false);
        setIsPaused(false);
        
        scriptProcessorRef.current?.disconnect();
        scriptProcessorRef.current = null;
        
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        
        inputAudioContextRef.current?.close().catch(console.error);
        inputAudioContextRef.current = null;
        
        outputSourcesRef.current.forEach(source => source.stop());
        outputSourcesRef.current.clear();
        
        outputAudioContextRef.current?.close().catch(console.error);
        outputAudioContextRef.current = null;
        
        sessionPromiseRef.current = null;
    }, []);

    const handleStop = useCallback(async () => {
        setState(ConversationState.IDLE);
        if (sessionPromiseRef.current) {
            try {
                const session = await sessionPromiseRef.current;
                session.close();
            } catch (error) {
                console.error('Error closing session:', error);
            }
        }
        cleanUp();
    }, [cleanUp]);

    const handleStart = useCallback(async () => {
        if (state !== ConversationState.IDLE && state !== ConversationState.ERROR) return;
        
        setTranscript([]);
        setState(ConversationState.CONNECTING);

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;

            // FIX: Cast window to `any` to allow access to vendor-prefixed `webkitAudioContext`.
            inputAudioContextRef.current = new ((window as any).AudioContext || (window as any).webkitAudioContext)({ sampleRate: INPUT_SAMPLE_RATE });
            outputAudioContextRef.current = new ((window as any).AudioContext || (window as any).webkitAudioContext)({ sampleRate: OUTPUT_SAMPLE_RATE });
            
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

            sessionPromiseRef.current = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                config: {
                    responseModalities: [Modality.AUDIO],
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
                    },
                    systemInstruction: 'You are a helpful and friendly assistant named Sam.',
                },
                callbacks: {
                    onopen: () => {
                        const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
                        const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
                        scriptProcessorRef.current = scriptProcessor;

                        scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                            if (isPaused) return;
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const pcmBlob = createBlob(inputData);
                            sessionPromiseRef.current?.then((session) => {
                                session.sendRealtimeInput({ media: pcmBlob });
                            });
                        };
                        source.connect(scriptProcessor);
                        scriptProcessor.connect(inputAudioContextRef.current!.destination);
                        setState(ConversationState.ACTIVE);
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        if (message.serverContent?.outputTranscription) {
                            currentOutputTranscriptionRef.current += message.serverContent.outputTranscription.text;
                        }
                        if (message.serverContent?.inputTranscription) {
                            currentInputTranscriptionRef.current += message.serverContent.inputTranscription.text;
                        }

                        if (message.serverContent?.turnComplete) {
                            const userTurn = currentInputTranscriptionRef.current.trim();
                            const aiTurn = currentOutputTranscriptionRef.current.trim();
                            
                            setTranscript(prev => {
                                const newTranscript = [...prev];
                                if (userTurn) newTranscript.push({ speaker: 'user', text: userTurn });
                                if (aiTurn) newTranscript.push({ speaker: 'ai', text: aiTurn });
                                return newTranscript;
                            });
                            
                            currentInputTranscriptionRef.current = '';
                            currentOutputTranscriptionRef.current = '';
                        }

                        const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
                        if (audioData) {
                            setIsAiSpeaking(true);
                            const audioContext = outputAudioContextRef.current;
                            if (!audioContext) return;

                            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, audioContext.currentTime);
                            
                            const audioBuffer = await decodeAudioData(decode(audioData), audioContext, OUTPUT_SAMPLE_RATE, 1);
                            
                            const source = audioContext.createBufferSource();
                            source.buffer = audioBuffer;
                            source.connect(audioContext.destination);
                            
                            source.addEventListener('ended', () => {
                                outputSourcesRef.current.delete(source);
                                if (outputSourcesRef.current.size === 0) {
                                    setIsAiSpeaking(false);
                                }
                            });
                            
                            source.start(nextStartTimeRef.current);
                            nextStartTimeRef.current += audioBuffer.duration;
                            outputSourcesRef.current.add(source);
                        }
                        
                        if (message.serverContent?.interrupted) {
                           outputSourcesRef.current.forEach(source => source.stop());
                           outputSourcesRef.current.clear();
                           nextStartTimeRef.current = 0;
                           setIsAiSpeaking(false);
                        }
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error('Session error:', e);
                        setState(ConversationState.ERROR);
                        cleanUp();
                    },
                    onclose: () => {
                         cleanUp();
                         setState(ConversationState.IDLE);
                    },
                },
            });
        } catch (error) {
            console.error('Failed to start conversation:', error);
            setState(ConversationState.ERROR);
            cleanUp();
        }
    }, [state, cleanUp, isPaused]);

    const handleTogglePause = () => {
        if (state !== ConversationState.ACTIVE) return;
        setIsPaused(prev => !prev);
        if (outputAudioContextRef.current) {
            if (isPaused) {
                outputAudioContextRef.current.resume();
            } else {
                outputAudioContextRef.current.suspend();
            }
        }
    };
    
    return (
        <div className="relative h-screen w-full flex flex-col items-center justify-center bg-black text-white overflow-hidden p-4">
            <div className="absolute top-0 left-0 right-0 p-4 h-2/3 overflow-y-auto space-y-4">
                 {transcript.map((entry, index) => (
                    <div key={index} className={`flex ${entry.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-xl p-3 rounded-lg ${entry.speaker === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-white'}`}>
                            <p>{entry.text}</p>
                        </div>
                    </div>
                ))}
            </div>

            <div className="relative h-64 w-64 flex items-center justify-center">
                 <div className="absolute h-64 w-64 rounded-full bg-white/5 transition-all duration-300"></div>
                 <div className={`h-48 w-48 rounded-full bg-white/10 transition-transform duration-300 ${isAiSpeaking ? 'scale-110' : 'scale-100'}`}></div>
                 <Waveform isAnimating={isAiSpeaking} />
            </div>

            <Controls
                state={state}
                isPaused={isPaused}
                onStart={handleStart}
                onStop={handleStop}
                onTogglePause={handleTogglePause}
            />
        </div>
    );
};

export default App;