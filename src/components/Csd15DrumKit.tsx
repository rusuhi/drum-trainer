import React from 'react';
import {
  KICK_PEDAL_BOX,
  KIT_BASE_IMAGE_SIZE,
  KIT_SVG_VIEWBOX,
  PAD_META,
  PAD_SVG_GEOMETRY,
} from '../midi/midiMapper';
import type { DrumVoice, KitPadId, PadGlowState } from '../types/drum';

export interface Csd15DrumKitProps {
  padGlows: Record<KitPadId, PadGlowState>;
  onPadHit: (voice: DrumVoice, velocity?: number) => void;
}

const PAD_ORDER: KitPadId[] = [
  'crash',
  'ride',
  'tom1',
  'tom2',
  'hihat',
  'snare',
  'tom3',
  'kick',
  'hihat_pedal',
];

const DEFAULT_VOICE_FOR_PAD: Record<KitPadId, DrumVoice> = {
  hihat: 'hihat_closed',
  hihat_pedal: 'hihat_pedal',
  crash: 'crash',
  snare: 'snare',
  tom1: 'tom1',
  kick: 'kick',
  tom2: 'tom2',
  tom3: 'tom3',
  ride: 'ride',
};

export const Csd15DrumKit: React.FC<Csd15DrumKitProps> = ({
  padGlows,
  onPadHit,
}) => {
  const hihatGlow = padGlows.hihat;
  const pedalGlow = padGlows.hihat_pedal;
  const isHiHatOpenActive = Boolean(hihatGlow?.isOpenHiHat && hihatGlow.intensity > 0.05);
  const isHiHatClosedActive = Boolean(
    hihatGlow && !hihatGlow.isOpenHiHat && hihatGlow.intensity > 0.05,
  );
  const isPedalChickActive = Boolean(
    pedalGlow?.isPedalChick || (pedalGlow?.intensity ?? 0) > 0.05,
  );

  const handlePadPointerDown = (
    e: React.PointerEvent<SVGElement>,
    padId: KitPadId,
  ) => {
    e.preventDefault();
    e.stopPropagation();

    if (padId === 'hihat') {
      const voice: DrumVoice = e.shiftKey ? 'hihat_open' : 'hihat_closed';
      onPadHit(voice, 110);
      return;
    }

    if (padId === 'snare') {
      const voice: DrumVoice = e.shiftKey ? 'snare_rim' : 'snare';
      onPadHit(voice, 110);
      return;
    }

    onPadHit(DEFAULT_VOICE_FOR_PAD[padId], 110);
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden px-2 pb-1">
      <svg
        viewBox={KIT_SVG_VIEWBOX}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full max-h-full select-none touch-none"
        aria-label="Carlsbro CSD15 Sanal Bateri Kiti"
      >
        <defs>
          <filter id="kit-pad-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <linearGradient id="kit-fade-left" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0B0F1A" stopOpacity="1" />
            <stop offset="100%" stopColor="#0B0F1A" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="kit-fade-right" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0B0F1A" stopOpacity="0" />
            <stop offset="100%" stopColor="#0B0F1A" stopOpacity="1" />
          </linearGradient>
          <linearGradient id="kit-fade-top" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0B0F1A" stopOpacity="1" />
            <stop offset="100%" stopColor="#0B0F1A" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="kit-fade-bottom" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0B0F1A" stopOpacity="0" />
            <stop offset="100%" stopColor="#0B0F1A" stopOpacity="1" />
          </linearGradient>

          {PAD_ORDER.map((padId) => {
            const color = PAD_META[padId].color;
            return (
              <radialGradient
                key={`grad-${padId}`}
                id={`pad-radial-${padId}`}
                cx="50%"
                cy="50%"
                r="50%"
              >
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                <stop offset="45%" stopColor={color} stopOpacity="0.65" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </radialGradient>
            );
          })}
        </defs>

        {/* Base CSD15 Kit Photo */}
        <image
          href="./assets/csd15-kit-base.png"
          x="0"
          y="0"
          width={KIT_BASE_IMAGE_SIZE.width}
          height={KIT_BASE_IMAGE_SIZE.height}
          preserveAspectRatio="none"
        />

        {/* Seamless Edge Vignette into #0B0F1A */}
        <g pointerEvents="none">
          <rect x="215" y="28" width="58" height="700" fill="url(#kit-fade-left)" />
          <rect x="1071" y="28" width="58" height="700" fill="url(#kit-fade-right)" />
          <rect x="215" y="28" width="914" height="30" fill="url(#kit-fade-top)" />
          <rect x="215" y="692" width="914" height="36" fill="url(#kit-fade-bottom)" />
        </g>

        {/* Interactive Pad Overlays */}
        {PAD_ORDER.map((padId) => {
          const geom = PAD_SVG_GEOMETRY[padId];
          const meta = PAD_META[padId];
          const glow = padGlows[padId] ?? { intensity: 0, lastHitMs: 0 };
          const intensity = Math.max(0, Math.min(1, glow.intensity));
          const isActive = intensity > 0.05;
          const isGuide = Boolean(glow.isGuidePulse);

          // Special 3-state Hi-Hat visuals
          const showOpenHalo = padId === 'hihat' && isHiHatOpenActive;
          const showPedalPressedForClosed =
            padId === 'hihat_pedal' && isHiHatClosedActive && !isPedalChickActive;

          const transform =
            geom.rot !== 0
              ? `rotate(${geom.rot} ${geom.cx} ${geom.cy})`
              : undefined;

          const labelY =
            padId === 'kick'
              ? geom.cy + 4
              : geom.cy + geom.ry + (padId === 'hihat_pedal' ? 14 : 18);

          return (
            <g
              key={padId}
              data-testid={`pad-${padId}`}
              data-active={isActive ? 'true' : 'false'}
              role="button"
              tabIndex={0}
              aria-label={`${meta.label} (${meta.keyboardHint})`}
              onPointerDown={(e) => handlePadPointerDown(e, padId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPadHit(DEFAULT_VOICE_FOR_PAD[padId], 110);
                }
              }}
              className="cursor-pointer outline-none"
            >
              {/* Standby Colored Rim */}
              <ellipse
                cx={geom.cx}
                cy={geom.cy}
                rx={geom.rx}
                ry={geom.ry}
                transform={transform}
                fill={
                  isActive
                    ? `url(#pad-radial-${padId})`
                    : 'rgba(255,255,255,0.01)'
                }
                fillOpacity={isActive ? 0.35 + intensity * 0.65 : 1}
                stroke={meta.color}
                strokeWidth={isActive ? 4.5 : 2.2}
                strokeOpacity={isActive ? 0.98 : 0.52}
                filter={isActive ? 'url(#kit-pad-glow)' : undefined}
              />

              {/* Closed Hi-Hat Pedal Pressed Indicator */}
              {showPedalPressedForClosed && (
                <ellipse
                  cx={geom.cx}
                  cy={geom.cy}
                  rx={geom.rx * 0.85}
                  ry={geom.ry * 0.85}
                  transform={transform}
                  fill="rgba(34, 211, 238, 0.16)"
                  stroke="#22D3EE"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                />
              )}

              {/* Concentric Expanding Ripple Rings on Hit */}
              {isActive && (
                <>
                  <ellipse
                    cx={geom.cx}
                    cy={geom.cy}
                    rx={geom.rx + (1 - intensity) * 26 + 8}
                    ry={geom.ry + (1 - intensity) * 14 + 4}
                    transform={transform}
                    fill="none"
                    stroke={showOpenHalo ? '#FFFFFF' : meta.color}
                    strokeWidth={2.5}
                    strokeOpacity={intensity * 0.78}
                  />
                  <ellipse
                    cx={geom.cx}
                    cy={geom.cy}
                    rx={geom.rx + (1 - intensity) * 44 + 14}
                    ry={geom.ry + (1 - intensity) * 22 + 8}
                    transform={transform}
                    fill="none"
                    stroke={meta.color}
                    strokeWidth={1.6}
                    strokeOpacity={intensity * 0.45}
                  />
                </>
              )}

              {/* Open Hi-Hat Double Bright White-Cyan Ring + 'O' Halo centered on Hi-Hat bell */}
              {showOpenHalo && (
                <g filter="url(#kit-pad-glow)">
                  <ellipse
                    cx={geom.cx}
                    cy={geom.cy}
                    rx={geom.rx + 6}
                    ry={geom.ry + 5}
                    transform={transform}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={2.6}
                    strokeOpacity={0.95}
                  />
                  <circle
                    cx={geom.cx}
                    cy={geom.cy}
                    r={16}
                    fill="rgba(15, 23, 42, 0.72)"
                    stroke="#22D3EE"
                    strokeWidth={3}
                  />
                  <circle
                    cx={geom.cx}
                    cy={geom.cy}
                    r={10}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={2.2}
                  />
                </g>
              )}

              {/* Wait Mode Guide Pulse */}
              {isGuide && (
                <g transform={transform}>
                  <ellipse
                    cx={geom.cx}
                    cy={geom.cy}
                    rx={geom.rx + 10}
                    ry={geom.ry + 8}
                    fill="none"
                    stroke={meta.color}
                    strokeWidth={3.5}
                    strokeDasharray="10 6"
                    className="guide-pulse-svg"
                    filter="url(#kit-pad-glow)"
                  />
                </g>
              )}

              {/* Kick Pedal Interactive Box */}
              {padId === 'kick' && (
                <rect
                  x={KICK_PEDAL_BOX.x}
                  y={KICK_PEDAL_BOX.y}
                  width={KICK_PEDAL_BOX.width}
                  height={KICK_PEDAL_BOX.height}
                  rx={12}
                  fill={
                    isActive
                      ? 'rgba(251, 146, 60, 0.28)'
                      : 'rgba(255, 255, 255, 0.01)'
                  }
                  stroke="#FB923C"
                  strokeWidth={isActive ? 3.5 : 1.5}
                  strokeOpacity={isActive ? 0.95 : 0.45}
                />
              )}

              {/* Pad Label Pill */}
              <g pointerEvents="none">
                <rect
                  x={geom.cx - 38}
                  y={labelY - 10}
                  width={76}
                  height={20}
                  rx={10}
                  fill="rgba(11, 15, 26, 0.85)"
                  stroke={meta.color}
                  strokeWidth={1.2}
                  strokeOpacity={isActive || isGuide ? 0.95 : 0.45}
                />
                <text
                  x={geom.cx}
                  y={labelY + 3.5}
                  textAnchor="middle"
                  fill={isActive ? '#FFFFFF' : '#E2E8F0'}
                  fontSize="10.5"
                  fontWeight="700"
                  letterSpacing="0.04em"
                >
                  {meta.label.toUpperCase()}
                </text>
              </g>
            </g>
          );
        })}

        {/* Touch-friendly Open Hi-Hat & Snare Rim Quick Zones */}
        <g
          data-testid="pad-hihat-open"
          role="button"
          tabIndex={0}
          aria-label="Açık Hi-Hat (U)"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPadHit('hihat_open', 110);
          }}
          className="cursor-pointer outline-none"
        >
          <rect
            x={PAD_SVG_GEOMETRY.hihat.cx - 44}
            y={PAD_SVG_GEOMETRY.hihat.cy - PAD_SVG_GEOMETRY.hihat.ry - 46}
            width={88}
            height={22}
            rx={11}
            fill={
              isHiHatOpenActive
                ? 'rgba(34, 211, 238, 0.35)'
                : 'rgba(11, 15, 26, 0.84)'
            }
            stroke="#22D3EE"
            strokeWidth={isHiHatOpenActive ? 2.2 : 1.2}
          />
          <text
            x={PAD_SVG_GEOMETRY.hihat.cx}
            y={PAD_SVG_GEOMETRY.hihat.cy - PAD_SVG_GEOMETRY.hihat.ry - 31.5}
            textAnchor="middle"
            fill="#A5F3FC"
            fontSize="10"
            fontWeight="700"
          >
            ○ AÇIK HH (U)
          </text>
        </g>

        <g
          data-testid="pad-snare-rim"
          role="button"
          tabIndex={0}
          aria-label="Snare Rim (R)"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPadHit('snare_rim', 110);
          }}
          className="cursor-pointer outline-none"
        >
          <rect
            x={PAD_SVG_GEOMETRY.snare.cx - 32}
            y={PAD_SVG_GEOMETRY.snare.cy - PAD_SVG_GEOMETRY.snare.ry - 24}
            width={64}
            height={18}
            rx={9}
            fill="rgba(11, 15, 26, 0.84)"
            stroke="#F43F5E"
            strokeWidth={1.1}
            strokeOpacity={0.75}
          />
          <text
            x={PAD_SVG_GEOMETRY.snare.cx}
            y={PAD_SVG_GEOMETRY.snare.cy - PAD_SVG_GEOMETRY.snare.ry - 11.5}
            textAnchor="middle"
            fill="#FDA4AF"
            fontSize="9.5"
            fontWeight="700"
          >
            RIM (R)
          </text>
        </g>
      </svg>
    </div>
  );
};
