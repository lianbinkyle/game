#version 300 es
precision highp float;
precision highp sampler2DShadow;

//#include "common.glsl"

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUV;
in vec2 vUV1;
in vec4 vColor;
in vec4 vShadowCoord;
in vec4 vTint;
in float vSway;

uniform sampler2D uAlbedo;
uniform sampler2D uNormalMap;
uniform sampler2D uORM;
#ifdef LIGHTMAP
uniform sampler2D uLightmap;
#endif
uniform sampler2DShadow uShadowMap;
uniform samplerCube uProbe;

uniform float uNormalStrength;
uniform vec2 uUVScale;
uniform float uShadowTexel;
uniform float uShadowStrength;
uniform float uProbeIntensity;
uniform float uProbeMaxLod;
uniform float uAlphaCutoff;
uniform float uEmissiveStrength;

out vec4 fragColor;

float sampleShadow(vec4 sc, float ndl) {
  vec3 proj = sc.xyz / max(sc.w, 1e-5);
  proj = proj * 0.5 + 0.5;
  if (proj.z > 1.0 || proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0) {
    return 1.0;
  }
  // 斜率相关偏移：避免自阴影条纹
  float bias = mix(0.0016, 0.0004, clamp(ndl, 0.0, 1.0));
  float sum = 0.0;
  for (int y = -1; y <= 1; ++y) {
    for (int x = -1; x <= 1; ++x) {
      vec2 off = vec2(float(x), float(y)) * uShadowTexel;
      sum += texture(uShadowMap, vec3(proj.xy + off, proj.z - bias));
    }
  }
  return sum / 9.0;
}

// GGX 高光（太阳直射）
float ggxSpec(vec3 N, vec3 V, vec3 L, float rough) {
  vec3 H = normalize(V + L);
  float a = max(rough * rough, 0.008);
  float a2 = a * a;
  float ndh = max(dot(N, H), 0.0);
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  d = a2 / (PI * d * d + 1e-6);
  float ndv = max(dot(N, V), 1e-4);
  float ndl = max(dot(N, L), 1e-4);
  float k = a * 0.5;
  float gv = ndv / (ndv * (1.0 - k) + k);
  float gl = ndl / (ndl * (1.0 - k) + k);
  return d * gv * gl / (4.0 * ndv * ndl) * ndl;
}

void main() {
  vec2 uv = vUV * uUVScale;

  vec4 albedoTex = texture(uAlbedo, uv);
  vec3 albedo = albedoTex.rgb * vColor.rgb * vTint.rgb;

  vec3 orm = texture(uORM, uv).rgb;
  float ao = orm.r;
  float rough = clamp(orm.g, 0.04, 1.0);
  float metal = orm.b;

  vec3 N = normalize(vNormal);
#ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) N = -N;
#endif

  // 法线贴图（切线基由屏幕空间导数求得）
  vec3 nt = texture(uNormalMap, uv).xyz * 2.0 - 1.0;
  nt.xy *= uNormalStrength;
  mat3 tbn = cotangentFrame(N, vWorldPos, uv);
  N = normalize(tbn * nt);

  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = uSunDir;

  float ndl = dot(N, L);
  float ndlWrap = clamp((ndl + 0.35) / 1.35, 0.0, 1.0);   // 柔和包裹光，避免暗面死黑

  float shadow = sampleShadow(vShadowCoord, max(ndl, 0.0));
  shadow = mix(1.0, shadow, uShadowStrength);

  // 环境光（半球）+ 顶点 AO + 光照贴图
  // AO 只衰减一部分环境光：实时管线没有 GI，阴影区若被 AO 压到 0 就会死黑
  // （草地上那一颗颗黑点就是小石块的投影）。留 45% 底噪模拟间接光。
  vec3 ambient = hemiAmbient(N) * mix(0.45, 1.0, ao);
#ifdef LIGHTMAP
  vec3 lm = texture(uLightmap, vUV1).rgb;
  ambient *= lm;
#endif

  // 太阳直射
  vec3 diffuse = albedo * (1.0 - metal) * uSunColor * ndlWrap * shadow;
  float spec = ggxSpec(N, V, L, rough) * shadow;
  vec3 specular = mix(vec3(1.0), albedo, metal) * uSunColor * spec;

  // 反射探针（镜面环境）
  vec3 R = reflect(-V, N);
  float lod = rough * uProbeMaxLod;
  vec3 probe = textureLod(uProbe, R, lod).rgb * uProbeIntensity;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 envSpec = probe * mix(fres, 1.0, metal) * (1.0 - rough * 0.75);

#ifdef FOLIAGE
  // 叶片透光：背光时透出一层绿色
  float back = max(-ndl, 0.0);
  diffuse += albedo * uSunColor * back * 0.35 * shadow;
  ambient += albedo * uSunColor * 0.12;
#endif

  vec3 color = diffuse + specular + ambient * albedo + envSpec;

  // 顶部补光：对应 Blender 侧的 1400W 大面积冷色面光。
  // 实时管线没有 GI，阴影区只剩半球环境光会死黑（草地上一颗颗黑点）；
  // 这盏不受阴影贴图约束的柔光把阴影区托起来，等价于一次廉价 GI 近似。
  float ndf = max(dot(N, uFillDir), 0.0);
  color += albedo * uFillColor * ndf;

#ifdef EMISSIVE
  color += albedo * uEmissiveStrength;
#endif

  // 高度雾
  float dist = length(uCameraPos - vWorldPos);
  float fog = fogAmount(dist, vWorldPos.y);
  color = mix(color, uFogColor, fog);

  fragColor = vec4(color, albedoTex.a * vColor.a);
}
