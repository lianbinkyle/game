#version 300 es
precision highp float;

//#include "common.glsl"

in vec2 vUV;
uniform mat4 uInvViewProj;
uniform float uSkyIntensity;
out vec4 fragColor;

void main() {
  vec4 far = uInvViewProj * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uCameraPos);

  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 zenith = uSkyColor * uSkyIntensity;
  vec3 horizon = mix(uFogColor, uSkyColor, 0.6);
  vec3 col = mix(horizon, zenith, pow(h, 0.75));

  float sd = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * pow(sd, 1400.0) * 8.0;   // 日盘
  col += uSunColor * pow(sd, 10.0) * 0.22;    // 大气光晕

  fragColor = vec4(col, 1.0);
}
