const identifier = /^[A-Za-z][A-Za-z0-9_-]*$/;

// Reuse the product's own root element. Extra wrappers change layout and selectors.
export function componentRegistry(definitions, escape) {
  const schema = Object.create(null);
  const css = [];
  for (const [name,{variants, tokens = {}, source}] of Object.entries(definitions)) {
    if (!identifier.test(name) || !Array.isArray(variants) || !variants.length ||
        variants.some(v => typeof v !== 'string' || !v.trim()) || new Set(variants).size !== variants.length) {
      throw new Error('Invalid component or variants: ' + name);
    }
    if (source !== undefined && (typeof source !== 'string' || !source.trim())) {
      throw new Error('Invalid component source: ' + name);
    }
    const bindings = Object.entries(tokens).map(([property,variable]) => {
      if (!/^[a-z][a-z-]*$/.test(property) || typeof variable !== 'string' || !/^--[\w-]+$/.test(variable)) {
        throw new Error('Invalid CSS binding: ' + name + '.' + property);
      }
      return property + ':var(' + variable + ')';
    });
    if (bindings.length) css.push('[data-screen] [data-component="' + name + '"]{' + bindings.join(';') + '}');
    schema[name] = {variants,tokens,source};
  }

  function forScreen(screen) {
    let instance = 0;
    return (name, variant, props = {}) => {
      if (!schema[name]?.variants.includes(variant)) throw new Error('Unknown variant: ' + name + '/' + variant);
      const id = screen + '-' + name + '-' + (++instance);
      const attrs = 'data-component="' + name + '" data-variant="' + escape(variant) + '"';
      if (typeof definitions[name].render !== 'function') throw new Error('Missing renderer: ' + name);
      const markup = definitions[name].render({attrs,id:escape(id),variant,escape},props);
      if (typeof markup !== 'string' || !markup.includes(attrs)) throw new Error('Place attrs on the root of ' + name);
      return markup;
    };
  }
  return {schema,css:css.join('\n'),forScreen};
}
