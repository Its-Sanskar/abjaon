import React from 'react';

interface AbjaOnLogoProps {
  variant?: 'navbar' | 'dark' | 'card';
  showTagline?: boolean;
  className?: string;
}

/**
 * Custom vector emblem mirroring the AbjaOn power-button + stethoscope + medical cross mark.
 */
export const AbjaOnEmblem: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="abjaonBrandGrad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#10b981" />
        <stop offset="55%" stopColor="#0d9488" />
        <stop offset="100%" stopColor="#0f2942" />
      </linearGradient>
    </defs>
    {/* Outer Power Arc */}
    <path
      d="M21 15.5C14.8 19.6 11 26.6 11 34.2C11 45.8 20.4 55 32 55C43.6 55 53 45.8 53 34.2C53 26.6 49.2 19.6 43 15.5"
      stroke="url(#abjaonBrandGrad)"
      strokeWidth="4.6"
      strokeLinecap="round"
    />
    {/* Power Stem */}
    <path d="M32 9V21" stroke="url(#abjaonBrandGrad)" strokeWidth="5.2" strokeLinecap="round" />
    {/* Stethoscope Arms */}
    <path
      d="M23 23C19 27 19 35.5 23.5 41.5C26 44.8 29.5 46.5 32 46.5C34.5 46.5 38 44.8 40.5 41.5C45 35.5 45 27 41 23"
      stroke="#0f2942"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    {/* Medical Cross */}
    <path
      d="M29.2 26.5H34.8V30.7H39V36.3H34.8V40.5H29.2V36.3H25V30.7H29.2V26.5Z"
      fill="#0d9488"
    />
  </svg>
);

export const AbjaOnLogo: React.FC<AbjaOnLogoProps> = ({
  variant = 'navbar',
  showTagline = true,
  className = '',
}) => {
  if (variant === 'card') {
    return (
      <div
        className={`inline-flex items-center justify-center bg-white rounded-2xl p-2 shadow-xl shadow-slate-950/20 ring-1 ring-slate-200/80 ${className}`}
      >
        <img
          src="/images/abjaon-logo.jpg"
          alt="AbjaOn — Online Doctor Consultation & Doctor On Call"
          className="h-20 w-20 sm:h-24 sm:w-24 object-contain rounded-xl"
        />
      </div>
    );
  }

  const isDark = variant === 'dark';

  return (
    <div className={`inline-flex items-center space-x-2.5 min-w-0 ${className}`}>
      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-center p-0.5 flex-shrink-0">
        <AbjaOnEmblem className="w-8 h-8" />
      </div>
      <div className="min-w-0">
        <div
          className="font-extrabold text-lg leading-none tracking-tight flex items-baseline"
          style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
        >
          <span className={isDark ? 'text-white' : 'text-[#0f2942]'}>Abja</span>
          <span className="text-emerald-500">On</span>
        </div>
        {showTagline && (
          <span
            className={`text-[9.5px] font-bold tracking-wider uppercase block mt-0.5 truncate ${
              isDark ? 'text-teal-300' : 'text-teal-700'
            }`}
          >
            Doctor On Call
          </span>
        )}
      </div>
    </div>
  );
};
