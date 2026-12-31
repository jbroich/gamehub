/** A program for the graphics card, and how to tell it something. */
export interface Program {
  program: WebGLProgram;
  find: (name: string) => WebGLUniformLocation | null;
}

/** What the smaller shapes of the arcade are painted with, close to WebGL. */
export class Graphics {
  /** A square from 0 to 1, which every program moves to its place. */
  readonly square: WebGLVertexArrayObject;

  constructor(readonly context: WebGL2RenderingContext) {
    this.square = this.storeNumbers(
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      [2],
    );
  }

  createProgram(source: { vertex: string; fragment: string }): Program {
    const { context } = this;
    const program = context.createProgram();
    for (const [type, code] of [
      [context.VERTEX_SHADER, source.vertex],
      [context.FRAGMENT_SHADER, source.fragment],
    ] as const) {
      const shader = context.createShader(type);
      if (!shader) throw new Error("The graphics card is not available");
      context.shaderSource(shader, code);
      context.compileShader(shader);
      context.attachShader(program, shader);
      if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
        throw new Error(context.getShaderInfoLog(shader) ?? "Invalid shader");
      }
    }
    context.linkProgram(program);
    if (!context.getProgramParameter(program, context.LINK_STATUS)) {
      throw new Error(context.getProgramInfoLog(program) ?? "Invalid program");
    }
    const locations = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      find(name) {
        if (!locations.has(name)) {
          locations.set(name, context.getUniformLocation(program, name));
        }
        return locations.get(name) ?? null;
      },
    };
  }

  /** @param sizes how many numbers every input of the program gets */
  storeNumbers(
    numbers: Float32Array<ArrayBuffer>,
    sizes: readonly number[],
    order?: Uint32Array<ArrayBuffer>,
  ): WebGLVertexArrayObject {
    const { context } = this;
    const buffer = context.createBuffer();
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.bufferData(context.ARRAY_BUFFER, numbers, context.STATIC_DRAW);
    const corners = this.describeNumbers(buffer, sizes);
    if (order) {
      context.bindVertexArray(corners);
      context.bindBuffer(context.ELEMENT_ARRAY_BUFFER, context.createBuffer());
      context.bufferData(
        context.ELEMENT_ARRAY_BUFFER,
        order,
        context.STATIC_DRAW,
      );
      context.bindVertexArray(null);
    }
    return corners;
  }

  describeNumbers(
    buffer: WebGLBuffer,
    sizes: readonly number[],
  ): WebGLVertexArrayObject {
    const { context } = this;
    const corners = context.createVertexArray();
    context.bindVertexArray(corners);
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    const stride = sizes.reduce((sum, size) => sum + size, 0) * 4;
    let offset = 0;
    sizes.forEach((size, location) => {
      context.enableVertexAttribArray(location);
      context.vertexAttribPointer(
        location,
        size,
        context.FLOAT,
        false,
        stride,
        offset,
      );
      offset += size * 4;
    });
    context.bindVertexArray(null);
    return corners;
  }

  storeImage(image: TexImageSource): WebGLTexture {
    const texture = this.context.createTexture();
    this.replaceImage(texture, image);
    return texture;
  }

  replaceImage(texture: WebGLTexture, image: TexImageSource) {
    const { context } = this;
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.RGBA,
      context.RGBA,
      context.UNSIGNED_BYTE,
      image,
    );
    context.generateMipmap(context.TEXTURE_2D);
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR_MIPMAP_LINEAR,
    );
    this.keepInsideImage();
    const sharpness = context.getExtension("EXT_texture_filter_anisotropic");
    if (sharpness) {
      context.texParameterf(
        context.TEXTURE_2D,
        sharpness.TEXTURE_MAX_ANISOTROPY_EXT,
        4,
      );
    }
  }

  removeImage(texture: WebGLTexture) {
    this.context.deleteTexture(texture);
  }

  keepInsideImage() {
    const { context } = this;
    for (const direction of [context.TEXTURE_WRAP_S, context.TEXTURE_WRAP_T]) {
      context.texParameteri(
        context.TEXTURE_2D,
        direction,
        context.CLAMP_TO_EDGE,
      );
    }
  }

  setImage(
    location: WebGLUniformLocation | null,
    texture: WebGLTexture,
    unit: number,
  ) {
    const { context } = this;
    context.activeTexture(context.TEXTURE0 + unit);
    context.bindTexture(context.TEXTURE_2D, texture);
    context.uniform1i(location, unit);
    context.activeTexture(context.TEXTURE0);
  }

  drawSquare() {
    const { context } = this;
    context.bindVertexArray(this.square);
    context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
  }
}
