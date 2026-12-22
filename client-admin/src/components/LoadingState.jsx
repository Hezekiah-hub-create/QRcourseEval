import React from 'react';

const spinKeyframes = `
@keyframes htu-spin {
  to { transform: rotate(360deg); }
}
@keyframes htu-shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
`;

let stylesInjected = false;
function ensureStyles() {
  if (stylesInjected || typeof document === 'undefined') return;
  const el = document.createElement('style');
  el.setAttribute('data-htu-loading', 'true');
  el.textContent = spinKeyframes;
  document.head.appendChild(el);
  stylesInjected = true;
}

const shimmerBg = {
  background: 'linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%)',
  backgroundSize: '200% 100%',
  animation: 'htu-shimmer 1.4s ease-in-out infinite',
};

const SkeletonBlock = ({ width = '100%', height = 14, radius = 6, style = {} }) => (
  <div style={{ width, height, borderRadius: radius, ...shimmerBg, ...style }} />
);

/**
 * Custom branded HTU loading component — replaces plain "Loading..." text strings.
 * Variants: 'page' (spinner + subtle skeleton), 'table', 'cards', 'inline'.
 */
const LoadingState = ({ variant = 'page', label = 'Loading', fullHeight = false }) => {
  ensureStyles();

  if (variant === 'inline') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#475569', fontSize: 13, fontWeight: 500 }}>
        <span
          style={{
            width: 15,
            height: 15,
            borderRadius: '50%',
            border: '2px solid #cbd5e1',
            borderTopColor: '#000066',
            animation: 'htu-spin 0.7s linear infinite',
            display: 'inline-block',
          }}
        />
        <span>{label}</span>
      </span>
    );
  }

  if (variant === 'table') {
    return (
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 12, paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
          <SkeletonBlock width="24%" height={12} />
          <SkeletonBlock width="30%" height={12} />
          <SkeletonBlock width="18%" height={12} />
          <SkeletonBlock width="16%" height={12} />
        </div>
        {[0, 1, 2, 3].map((row) => (
          <div key={row} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '6px 0' }}>
            <SkeletonBlock width="24%" height={16} />
            <SkeletonBlock width="30%" height={16} />
            <SkeletonBlock width="18%" height={16} />
            <SkeletonBlock width="16%" height={24} radius={6} />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <SkeletonBlock width={72} height={20} radius={6} />
              <SkeletonBlock width={54} height={20} radius={6} />
            </div>
            <SkeletonBlock width="82%" height={18} />
            <SkeletonBlock width="58%" height={13} />
            <SkeletonBlock width="100%" height={32} radius={8} style={{ marginTop: 4 }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: fullHeight ? '120px 24px' : '56px 24px',
        width: '100%',
      }}
    >
      <div style={{ position: 'relative', width: 44, height: 44 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '3px solid #e2e8f0',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '3px solid transparent',
            borderTopColor: '#000066',
            borderRightColor: '#1d4ed8',
            animation: 'htu-spin 0.75s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite',
          }}
        />
      </div>
      {label && (
        <div style={{ fontSize: 13, fontWeight: 600, color: '#334155', letterSpacing: '0.01em' }}>
          {label}
        </div>
      )}
    </div>
  );
};

export default LoadingState;
