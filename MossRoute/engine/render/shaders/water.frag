#version 300 es
precision highp float;

//#include "common.glsl"

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUV;

uniform samplerCube uProbe;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform float uProbeIntensity;
uniform float uReflectivity;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

  vec3 R = reflect(-V, N);
  R.y = abs(R.y) * 0.35 + R.y * 0.65;   // 避免采样到水面以下
  vec3 refl = textureLod(uProbe, R, 0.7).rgb * uProbeIntensity;

  // 浅水偏色 + 深水
  vec3 body = mix(uDeepColor, uShallowColor, clamp(vUV.y, 0.0, 1.0));

  // 阳光高光
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 420.0) * 1.6;

  vec3 color = mix(body, refl, clamp(fres * uReflectivity, 0.0, 0.95));
  color += uSunColor * spec;

  float dist = length(uCameraPos - vWorldPos);
  color = mix(color, uFogColor, fogAmount(dist, vWorldPos.y));

  fragColor = vec4(color, 0.88);
}
