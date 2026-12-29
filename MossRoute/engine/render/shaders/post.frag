#version 300 es
precision highp float;

//#include "common.glsl"

in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uDepth;

uniform vec2 uTexel;
uniform float uFocusDistance;   // 对焦距离（世界单位，米）
uniform float uFocusRange;      // 焦深范围
uniform float uAperture;        // 0 = 关闭景深
uniform float uBloomStrength;
uniform float uVignette;
uniform float uGrain;
uniform float uNear;
uniform float uFar;

out vec4 fragColor;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

void main() {
  vec3 color = texture(uScene, vUV).rgb;

  // ---- 景深：按弥散圆大小做圆盘采样（前景不渗透到背景）
  float depth = linearizeDepth(texture(uDepth, vUV).r);
  float coc = clamp(abs(depth - uFocusDistance) / max(uFocusRange, 0.01), 0.0, 1.0);
  coc = pow(coc, 1.6) * uAperture;
  if (coc > 0.004) {
    vec3 acc = color;
    float wsum = 1.0;
    const int TAPS = 10;
    for (int i = 0; i < TAPS; i++) {
      float a = float(i) * 2.39996323;
      float r = sqrt((float(i) + 0.5) / float(TAPS));
      vec2 off = vec2(cos(a), sin(a)) * r * coc * 14.0 * uTexel;
      vec2 suv = clamp(vUV + off, vec2(0.0), vec2(1.0));
      vec3 s = texture(uScene, suv).rgb;
      float sd = linearizeDepth(texture(uDepth, suv).r);
      float w = (sd > depth - 0.8) ? 1.0 : 0.3;
      acc += s * w;
      wsum += w;
    }
    color = acc / wsum;
  }

  color += texture(uBloom, vUV).rgb * uBloomStrength;
  color *= uExposure;
  color = acesTonemap(color);

  // ---- 微缩感调色：暖高光 + 适度提饱和 + 轻抬黑位
  // 饱和度/亮度是按「实时渲染 vs Cycles 参考图」的直方图与均值对齐过的：
  // 参考图饱和度 0.311、实时 0.223，这里补回并略微上浮。
  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(lum), color, 1.04);
  color = pow(color, vec3(0.975, 1.0, 1.035));
  color += vec3(0.008, 0.007, 0.010) * (1.0 - color);

  // 暗角
  vec2 q = vUV - 0.5;
  color *= 1.0 - uVignette * dot(q, q) * 1.9;

  // 胶片颗粒
  float g = fract(sin(dot(vUV * 1024.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  color += (g - 0.5) * uGrain;

  fragColor = vec4(color, 1.0);
}
