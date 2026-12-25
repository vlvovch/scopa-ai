// The night sky inside the dome, worked out per pixel: the look goes through
// the glass, is bent a little, and meets on its way the milky way, stars on
// spheres of different size, two small worlds and a cloud of light in the
// middle. So everything lies at its own depth and shifts when the head turns,
// without a single transparent layer. The cloud has no edge: a solid core
// was a black ball under a bell jar as soon as the head was bowed.
//
// PLAIN_SKY leaves out the two layers of small stars, for slow devices.
//
// Head coordinates; the dome is treated as an ellipsoid (skyRadii about
// skyCentre), which its surface follows closely enough.

/** Uniforms, varyings and functions, before main(). */
export const SKY_PARS = /* glsl */ `
varying vec3 vAt, vRay, vOut;
/** Distance from where the face is pearl through and through. */
varying float vBeyond;
uniform vec3 skyCentre, skyRadii;
/** From the head to the sky: the pole, about which the stars turn, becomes +y. */
uniform mat3 skyFrame;
/** How far the stars have turned (radians), length of their trails 0..1, brightness, seconds. */
uniform vec4 skyState;
/** Of the cloud in the middle: its colour, and the light of the whole sky by day or storm. */
uniform vec3 heartColor, skyTint;
/** The milky way begins where the pearl runs out, and goes this way round: its start, and square to its course. */
uniform vec3 streamFrom, streamPole;
/** The worlds: places from the middle of the dome, and radii. */
uniform vec4 world[ 2 ];
uniform vec3 worldLight[ 2 ];
/** Planes of their orbits. */
uniform vec3 orbit[ 2 ];
/** Where a shooting star is, which way it flies, and how bright it is. */
uniform vec3 meteorAt, meteorWay;
uniform float meteorLight;

const float TAU = 6.2831853;
/** Middle of the orbits, from the middle of the dome: above the brow, where the player looks in. */
const vec3 WORLDS = vec3( - 0.04, 0.36, 0.0 );

vec3 hash33( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.xxy + p.yxx ) * p.zyx );
}
float noise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  vec2 e = vec2( 0.0, 1.0 );
  return mix(
    mix( mix( hash33( i ).x, hash33( i + e.yxx ).x, f.x ), mix( hash33( i + e.xyx ).x, hash33( i + e.yyx ).x, f.x ), f.y ),
    mix( mix( hash33( i + e.xxy ).x, hash33( i + e.yxy ).x, f.x ), mix( hash33( i + e.xyy ).x, hash33( i + e.yyy ).x, f.x ), f.y ), f.z );
}

/**
 * Stars on a sphere, one in each cell of its latitudes. q = place on it (length 1), size = radius of the largest and
 * pixel = one pixel, both in radians; few = share of the cells that stay empty.
 */
vec3 stars( vec3 q, float turn, float rows, float salt, float size, float pixel, float few ) {
  float lat = asin( clamp( q.y, - 1.0, 1.0 ) );
  float row = ( lat / PI + 0.5 ) * rows, i = floor( row );
  float cells = max( 3.0, floor( 2.0 * rows * cos( ( ( i + 0.5 ) / rows - 0.5 ) * PI ) ) );
  float column = fract( ( atan( q.x, q.z ) + turn ) / TAU ) * cells, j = floor( column );
  vec3 r = hash33( vec3( i, j, salt ) ), s = hash33( vec3( j, salt, i + 7.0 ) );
  if ( s.x < few ) return vec3( 0.0 );
  float wide = TAU * cos( lat ) / cells;
  float along = ( column - j - 0.18 - 0.64 * r.x ) * wide;
  float across = ( row - i - 0.2 - 0.6 * r.y ) * PI / rows;
  // Racing stars draw trails behind them, as on a long exposure
  float trail = skyState.y * ( 0.8 - 0.64 * r.x ) * wide;
  float behind = clamp( along, 0.0, trail );
  float d = length( vec2( along - behind, across ) );
  float big = r.z * r.z * r.z;
  float own = size * ( 0.3 + 0.7 * big );
  // Never smaller than a pixel, but fainter instead
  float seen = max( own, 0.85 * pixel );
  float light = smoothstep( seen, seen * 0.4, d ) * ( own * own ) / ( seen * seen ) * ( 1.0 - 0.75 * behind / max( trail, 1e-4 ) );
  // The glow has to end where the cell does
  float edge = min( min( column - j, j + 1.0 - column ) * wide, min( row - i, i + 1.0 - row ) * PI / rows );
  light += 0.2 * big * exp( - d / ( 1.3 * own ) ) * smoothstep( 0.0, 0.03, edge );
  float twinkle = 0.78 + 0.22 * sin( skyState.w * ( 0.7 + 2.6 * s.y ) + 40.0 * s.z );
  vec3 tint = s.y < 0.62 ? mix( vec3( 0.62, 0.8, 1.0 ), vec3( 1.0 ), s.z ) : s.y < 0.84 ? vec3( 0.86, 0.74, 1.0 ) : vec3( 1.0, 0.86, 0.68 );
  return tint * light * twinkle * ( 0.8 + 2.4 * big );
}

/** A thin line where the look crosses the plane of an orbit; its distance along the look goes to far. */
float orbitLine( vec3 at, vec3 d, vec3 normal, float radius, float pixel, out float far ) {
  far = - dot( at, normal ) / dot( d, normal );
  if ( far < 0.0 ) return 0.0;
  float off = abs( length( at + d * far ) - radius );
  float wide = max( 0.004, 0.6 * pixel );
  return ( 0.004 / wide ) * smoothstep( wide, wide * 0.3, off );
}

/** Four fine ribs over the crown to the nape, where they meet. */
float ribs( vec3 at, float wide, float pixel ) {
  // Planes through the nape and a point under the face
  const vec3 NAPE = vec3( 0.0, - 0.1, - 0.95 );
  const vec3 UP = vec3( 0.0, 0.9806, 0.1961 );
  vec3 v = at - NAPE;
  float up = dot( v, UP );
  const float STEP = 0.52;
  float near = abs( fract( atan( v.x, up ) / STEP ) - 0.5 ) * STEP * length( vec2( v.x, up ) );
  float drawn = max( wide, 0.6 * pixel );
  return wide / drawn * ( 1.0 - smoothstep( drawn - 0.5 * pixel, drawn + 0.5 * pixel, near ) );
}

/** The milky way: out of the pearl of the forehead over the crown, ever wider and fainter. near = place on the glass (length 1). */
vec3 stream( vec3 near, out float dust ) {
  float along = atan( dot( near, cross( streamPole, streamFrom ) ), dot( near, streamFrom ) );
  float aside = dot( near, streamPole ) + 0.1 * sin( 2.3 * along );
  float wide = 0.13 + 0.12 * max( 0.0, along );
  float body = exp( - aside * aside / ( wide * wide ) ) * smoothstep( - 0.5, 0.0, along ) * smoothstep( 3.0, 1.2, along );
  dust = body;
  if ( body < 0.02 ) return vec3( 0.0 );
  vec3 p = near * 3.3 + vec3( 0.0, 0.0, 0.03 * skyState.w );
  float cloud = noise( p ) * 0.62 + noise( p * 2.7 + 7.0 ) * 0.38;
  vec3 tint = mix( vec3( 0.62, 0.66, 0.95 ), mix( vec3( 0.12, 0.26, 0.85 ), vec3( 0.34, 0.16, 0.62 ), smoothstep( 0.7, 1.9, along ) ), smoothstep( - 0.1, 0.8, along ) );
  return tint * body * smoothstep( 0.22, 0.78, cloud + 0.3 * smoothstep( 0.5, 0.0, along ) ) * mix( 0.8, 0.6, smoothstep( 0.0, 1.2, along ) );
}

/** What is seen through the glass at the point at along d, both from the middle of the dome; open = how much of what is behind the head shows. */
vec3 nightSky( vec3 at, vec3 d, float pixel, out float open ) {
  vec3 o = at / skyRadii, w = d / skyRadii;
  float ww = dot( w, w ), b = dot( o, w ) / ww;
  float miss = max( 0.0, dot( o, o ) - b * b * ww );
  float through = sqrt( max( 0.0, 1.0 - miss ) / ww );
  float grain = pixel / 0.8;

  // The far wall
  vec3 wall = normalize( o + w * ( through - b ) );
  float turn = skyState.x, power = skyState.z;
  vec3 light = mix( vec3( 0.004, 0.006, 0.035 ), vec3( 0.01, 0.024, 0.12 ), smoothstep( 0.75, - 0.6, wall.y ) ) * ( 0.3 + 0.7 * power );
  vec3 near = normalize( o + 0.1 * w );
  float dust;
  vec3 milk = stream( near, dust );
  light += power * stars( skyFrame * wall, turn, 13.0, 3.0, 0.034, grain, 0.25 ) * 1.4;

  // Half way in
  #ifndef PLAIN_SKY
    float middle = sqrt( max( 0.0, 0.56 - miss ) / ww );
    if ( middle > 0.0 ) light += 1.3 * power * stars( skyFrame * normalize( o + w * ( middle - b ) ), turn * 1.25 + 1.7, 13.0, 5.0, 0.027, grain * 1.35, 0.2 );
  #endif

  open = 0.03 + 0.3 * smoothstep( 0.55, 0.05, through );

  // The cloud in the middle, which has all the light of the head
  const vec3 HEART = vec3( 0.0, - 0.06, 0.08 );
  vec3 toHeart = HEART - at;
  float deep = dot( toHeart, d );
  vec3 past = toHeart - d * deep;
  light += heartColor * exp( - dot( past, past ) * 5.0 ) * smoothstep( - 0.3, 0.3, deep );

  // The sun stands behind them, up on the left of whoever looks: always a crescent, never a black hole
  vec3 sun = normalize( 0.8 * normalize( cross( vec3( 0.0, 1.0, 0.0 ), d ) ) + vec3( 0.0, 0.5, 0.0 ) + 0.42 * d );
  at -= WORLDS;
  for ( int i = 0; i < 2; i ++ ) {
    float where;
    float line = orbitLine( at, d, orbit[ i ], length( world[ i ].xyz ), pixel, where );
    light += line * vec3( 0.1, 0.15, 0.36 ) * ( 0.4 + 0.6 * power );
    vec3 to = world[ i ].xyz - at;
    float along = dot( to, d ), radius = world[ i ].w;
    if ( along < 0.0 ) continue;
    float aside = sqrt( max( 0.0, dot( to, to ) - along * along ) );
    float disc = smoothstep( radius + 0.6 * pixel, radius - 0.6 * pixel, aside );
    vec3 n = normalize( at + d * ( along - sqrt( max( 0.0, radius * radius - aside * aside ) ) ) - world[ i ].xyz );
    float day = smoothstep( - 0.04, 0.22, dot( n, sun ) );
    float spots = 0.78 + 0.3 * noise( n * 3.4 + float( i ) * 5.0 );
    light = mix( light, worldLight[ i ] * day * spots * ( 0.25 + 0.75 * power ) + vec3( 0.03, 0.045, 0.15 ), disc );
    open *= 1.0 - disc;
    light += ( 1.0 - disc ) * worldLight[ i ] * 0.09 * power * exp( - max( 0.0, aside - radius ) * 22.0 );
  }

  // Just below the glass; the finest of them are the dust of the milky way
  light += power * milk;
  light += power * 1.4 * stars( skyFrame * near, turn * 0.8 + 4.0, 12.0, 1.0, 0.026, grain, 0.2 );
  #ifndef PLAIN_SKY
    if ( dust > 0.02 ) light += power * 1.5 * dust * stars( near.zxy, 0.0, 30.0, 9.0, 0.018, grain, 0.1 );
  #endif
  if ( meteorLight > 0.0 ) {
    vec3 side = cross( meteorAt, meteorWay );
    float ahead = atan( dot( near, meteorWay ), dot( near, meteorAt ) );
    float off = asin( clamp( dot( near, side ), - 1.0, 1.0 ) );
    float tail = ahead < 0.0 ? exp( ahead * 2.0 ) * smoothstep( - 1.7, - 1.0, ahead ) : exp( - ahead * 40.0 );
    float wide = ( 0.032 + 0.7 * grain ) * mix( 0.35, 1.0, tail );
    light += meteorLight * tail * ( exp( - off * off / ( wide * wide ) ) * vec3( 3.4, 3.8, 4.4 ) + 0.4 * exp( - abs( off ) * 9.0 ) * vec3( 0.4, 0.6, 1.2 ) );
  }
  return light * skyTint;
}
`;

/** On the glass itself: how much of it is there, and fine silver ribs. */
export const SKY_SURFACE = /* glsl */ `
#include <metalnessmap_fragment>
float grain = min( 0.05, max( length( dFdx( vAt ) ), length( dFdy( vAt ) ) ) );
// The pearl does not end in a line but in wisps
float clear = smoothstep( 0.0, FADE, vBeyond + ( noise( vAt * 4.0 + 3.0 ) - 0.5 ) * 0.15 * smoothstep( 0.0, 0.12, vBeyond ) );
float silver = 0.6 * ribs( vAt, 0.0036, grain ) * smoothstep( 0.5, 1.0, clear );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.6, 0.65, 0.78 ), silver );
roughnessFactor = mix( roughnessFactor, 0.3, silver );
metalnessFactor = mix( metalnessFactor, 1.0, silver );
`;

/** After the normal is known: light from inside, and the bright rim of the glass. */
export const SKY_LIGHT = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 outward = normalize( vOut ), look = normalize( vRay );
  float grazing = 1.0 - saturate( dot( outward, - look ) );
  float open;
  vec3 night = nightSky( vAt - skyCentre, refract( look, outward, 0.86 ), grain, open );
  // Between day and night lies dusk
  night += 4.0 * clear * ( 1.0 - clear ) * ( 0.4 + 0.6 * skyState.z ) * vec3( 0.17, 0.19, 0.55 ) * skyTint;
  // The rim, and just inside it the inner side of the glass
  float wall = smoothstep( 0.1, 0.0, abs( grazing - 0.62 ) );
  night += vec3( 0.2, 0.34, 0.95 ) * ( 0.04 * wall + 0.8 * pow( grazing, 5.0 ) ) * ( 0.4 + 0.6 * skyState.z );
  // A bent highlight up on the left, and its faint answer below on the right: without them it could be cloth
  vec3 n = normalize( normal );
  float r = length( n.xy ), round_ = atan( n.y, n.x );
  float window = smoothstep( 0.09, 0.0, abs( r - 0.72 ) ) * smoothstep( 0.55, 0.1, abs( round_ - 2.35 ) );
  float answer = smoothstep( 0.06, 0.0, abs( r - 0.9 ) ) * smoothstep( 0.6, 0.0, abs( round_ - 0.35 ) );
  night += 0.34 * window * vec3( 0.75, 0.86, 1.0 ) + 0.2 * answer * vec3( 1.0, 0.72, 0.55 );
  totalEmissiveRadiance += night * ( 1.0 - silver );
  diffuseColor.a = clear * mix( 1.0 - open, 1.0, silver );
}
`;

/** Last: nothing shines or is mirrored where there is no glass yet. Otherwise that is not weakened by its being clear. */
export const SKY_OUT = /* glsl */ `
outgoingLight *= clear;
#include <opaque_fragment>
`;
