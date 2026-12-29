#version 300 es
precision highp float;

in vec2 vUV;
uniform sampler2D uSource;
uniform vec2 uDirection;   // 像素步长方向
out vec4 fragColor;

void main() {
  // 9 抽样高斯
  const float w0 = 0.2270270270;
  const float w1 = 0.1945945946;
  const float w2 = 0.1216216216;
  const float w3 = 0.0540540541;
  const float w4 = 0.0162162162;
  vec3 sum = texture(uSource, vUV).rgb * w0;
  sum += (texture(uSource, vUV + uDirection * 1.0).rgb + texture(uSource, vUV - uDirection * 1.0).rgb) * w1;
  sum += (texture(uSource, vUV + uDirection * 2.0).rgb + texture(uSource, vUV - uDirection * 2.0).rgb) * w2;
  sum += (texture(uSource, vUV + uDirection * 3.0).rgb + texture(uSource, vUV - uDirection * 3.0).rgb) * w3;
  sum += (texture(uSource, vUV + uDirection * 4.0).rgb + texture(uSource, vUV - uDirection * 4.0).rgb) * w4;
  fragColor = vec4(sum, 1.0);
}
