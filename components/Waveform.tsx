
import React from 'react';

interface WaveformProps {
  isAnimating: boolean;
}

const Waveform: React.FC<WaveformProps> = ({ isAnimating }) => {
  if (!isAnimating) {
    return null;
  }

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {[...Array(4)].map((_, i) => (
        <div
          key={i}
          className="absolute h-64 w-64 rounded-full border border-white/30"
          style={{
            animation: `ping-wave 2s cubic-bezier(0, 0, 0.2, 1) infinite`,
            animationDelay: `${i * 0.5}s`,
          }}
        />
      ))}
      <style>{`
        @keyframes ping-wave {
          75%, 100% {
            transform: scale(2);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
};

export default Waveform;
