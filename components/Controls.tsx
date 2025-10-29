
import React from 'react';
import { ConversationState } from '../types';

interface ControlsProps {
  state: ConversationState;
  isPaused: boolean;
  onStart: () => void;
  onStop: () => void;
  onTogglePause: () => void;
}

const PauseIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 21H8V3H10V21ZM16 3V21H14V3H16Z" fill="currentColor" />
  </svg>
);

const PlayIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 5V19L19 12L8 5Z" fill="currentColor"/>
    </svg>
);


const StopIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M14 1.41L12.59 0L7 5.59L1.41 0L0 1.41L5.59 7L0 12.59L1.41 14L7 8.41L12.59 14L14 12.59L8.41 7L14 1.41Z" fill="currentColor" />
  </svg>
);

const DotIndicator: React.FC = () => {
    return (
        <div className="flex items-center justify-center space-x-1.5">
            {[...Array(5)].map((_, i) => (
                <div 
                    key={i}
                    className={`h-1.5 w-1.5 rounded-full bg-white transition-all duration-300 ${i === 0 ? 'opacity-100' : 'opacity-40'}`}
                />
            ))}
        </div>
    );
};


const Controls: React.FC<ControlsProps> = ({ state, isPaused, onStart, onStop, onTogglePause }) => {
  const getStatusText = () => {
    switch (state) {
      case ConversationState.IDLE:
        return 'Tap to start';
      case ConversationState.CONNECTING:
        return 'Connecting...';
      case ConversationState.ACTIVE:
        return 'Start speaking';
      case ConversationState.ERROR:
        return 'Connection error. Tap to retry.';
      default:
        return '';
    }
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-transparent pb-8 sm:pb-12">
      <div className="flex flex-col items-center justify-center space-y-4">
        {state === ConversationState.ACTIVE && <DotIndicator />}
        <p className="text-white/70 text-sm">{getStatusText()}</p>
        <div className="flex items-center justify-center space-x-8">
          <button
            onClick={onTogglePause}
            disabled={state !== ConversationState.ACTIVE}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/50 transition-opacity disabled:opacity-30"
          >
            {isPaused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button
            onClick={state === ConversationState.ACTIVE ? onStop : onStart}
            disabled={state === ConversationState.CONNECTING}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EF5350] text-white transition-transform active:scale-90 disabled:bg-gray-500"
          >
            {state === ConversationState.ACTIVE ? <StopIcon /> : <MicIcon />}
          </button>
          <div className="h-12 w-12" />
        </div>
      </div>
    </div>
  );
};

// Dummy Mic Icon for the initial state. You can replace it with a more detailed SVG.
const MicIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm5 3a1 1 0 01-2 0V4a1 1 0 112 0v3zM4 8a1 1 0 011-1h1a1 1 0 010 2H5a1 1 0 01-1-1zm12 0a1 1 0 00-1-1h-1a1 1 0 100 2h1a1 1 0 001-1zM4.707 11.293a1 1 0 01-1.414 0l-1-1a1 1 0 011.414-1.414l1 1a1 1 0 010 1.414zm12.007 0a1 1 0 010-1.414l1-1a1 1 0 011.414 1.414l-1 1a1 1 0 01-1.414 0zM10 15a1 1 0 011-1h2a1 1 0 110 2h-2a1 1 0 01-1-1zM7 14a1 1 0 100 2h1a1 1 0 100-2H7z" clipRule="evenodd" />
    </svg>
);

export default Controls;
