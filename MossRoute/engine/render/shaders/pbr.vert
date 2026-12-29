#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec2 aUV1;
layout(location = 4) in vec4 aColor;

#ifdef INSTANCED
layout(location = 5) in vec4 iOffsetScale;  // xyz 偏移, w 统一缩放
layout(location = 6) in vec4 iRot;         // cos, sin, 风强度, 相位
layout(location = 7) in vec4 iTint;        // rgb 染色
#endif

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform float uWindStrength;
uniform float uTime;      // 植被摆动相位（与片元着色器共用同一时间基准）
uniform vec3 uCameraPos;
uniform vec2 uInstanceFade;  // x = 开始淡出的距离, y = 完全消失的距离（0 = 不淡出）

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUV;
out vec2 vUV1;
out vec4 vColor;
out vec4 vShadowCoord;
out vec4 vTint;
out float vSway;

void main() {
  vec3 pos = aPosition;
  vec3 nrm = aNormal;
  vec4 tint = vec4(1.0);
  float swayPhase = 0.0;

#ifdef INSTANCED
  float c = iRot.x;
  float s = iRot.y;
  mat3 rot = mat3(c, 0.0, -s,
                  0.0, 1.0, 0.0,
                  s, 0.0, c);
  pos = rot * (pos * iOffsetScale.w);
  nrm = rot * nrm;
  tint = vec4(iTint.rgb, 1.0);
  swayPhase = iRot.w;

  // 远距离淡出：越远越小，缩到 0 时三角形退化、不产生任何像素。
  // CPU 端已在 uInstanceFade.y 之外把实例整个剔掉，这里只负责
  // fadeStart..fadeEnd 这段的渐变，避免剔除边界上的硬切跳变。
  if (uInstanceFade.y > 0.0) {
    vec3 instWorld = (uModel * vec4(iOffsetScale.xyz, 1.0)).xyz;
    float d = distance(instWorld, uCameraPos);
    float k = 1.0 - smoothstep(uInstanceFade.x, uInstanceFade.y, d);
    pos *= k;
  }
#endif

#ifdef FOLIAGE
  // 草/苔藓/树叶：以高度为权重的双频摆动，避免整齐划一的机械感
  float h = max(pos.y, 0.0);
  float amp = uWindStrength * h;
  float p = swayPhase * 6.28318;
  pos.x += (sin(uTime * 1.9 + p) * 0.65 + sin(uTime * 4.3 + p * 1.7) * 0.18) * amp;
  pos.z += (cos(uTime * 1.6 + p + 1.1) * 0.55 + cos(uTime * 3.7 + p * 2.3) * 0.15) * amp;
  vSway = h;
#else
  vSway = 0.0;
#endif

  vec4 world = uModel * vec4(pos, 1.0);
#ifdef INSTANCED
  // 实例的世界空间偏移：网格本身是以底面为原点的局部坐标
  // （草簇 0.2m、苔藓球 0.4m），iOffsetScale.xyz 才是它在关卡里的落点。
  // 这一步漏掉的话，所有实例都会叠在世界原点上 —— 草簇等于没画。
  world.xyz += iOffsetScale.xyz;
#endif
  vWorldPos = world.xyz;
  vNormal = normalize(mat3(uModel) * nrm);
  vUV = aUV;
  vUV1 = aUV1;
  vColor = aColor;
  vTint = tint;
  vShadowCoord = uLightViewProj * world;
  gl_Position = uViewProj * world;
}
