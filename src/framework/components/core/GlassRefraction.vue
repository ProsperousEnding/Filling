<template>
  <svg width="0" height="0" class="absolute pointer-events-none" aria-hidden="true" focusable="false">
    <defs>
      <filter id="filling-glass-edge" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
        <!-- Offset opposite edges of the filter bounds. A neutral 0.5 leaves the center unchanged. -->
        <feFlood flood-color="white" result="pane" />
        <feOffset in="pane" dx="-5" result="left" />
        <feOffset in="pane" dx="5" result="right" />
        <feComposite in="left" in2="right" operator="arithmetic" k2=".5" k3="-.5" k4=".5" />
        <feColorMatrix values="0 0 0 1 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1" result="horizontal" />
        <feOffset in="pane" dy="-5" result="top" />
        <feOffset in="pane" dy="5" result="bottom" />
        <feComposite in="top" in2="bottom" operator="arithmetic" k2=".5" k3="-.5" k4=".5" />
        <feColorMatrix values="0 0 0 0 0  0 0 0 1 0  0 0 0 0 0  0 0 0 0 1" />
        <!-- Smooth the displacement map, not the cover or the text. -->
        <feBlend in2="horizontal" mode="screen" />
        <feGaussianBlur stdDeviation="4" edgeMode="duplicate" result="bevel" />
        <feDisplacementMap in="SourceGraphic" in2="bevel" scale="30" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>
</template>
