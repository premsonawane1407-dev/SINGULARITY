// Full-screen triangle. `position` is already in clip space; no matrices are involved because the
// fragment shader builds its own per-pixel rays from the camera uniforms.
out vec2 vNdc;

void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
