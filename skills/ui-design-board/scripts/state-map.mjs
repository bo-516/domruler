// Describe observed behavior before generating HTML. This ledger deliberately
// carries no screenshots, form values, selectors, or executable page code.
export function createStateMap({states, start, edges = []}) {
  if (!Array.isArray(states) || !states.length) throw new Error('Provide at least one state');
  const byId = new Map();
  const key = value => typeof value === 'string' && value.length && !/[\s#]/.test(value);
  const nodes = states.map(entry => {
    const state = typeof entry === 'string' ? {id:entry} : entry;
    const {id, screen, variant, component, merge, reason, evidence} = state;
    if (!key(id) || byId.has(id)) throw new Error('Invalid or duplicate state ID: ' + id);
    const node = {id};
    if (evidence !== undefined) {
      if (!['observed','inferred','proposed'].includes(evidence)) throw new Error('Invalid evidence for ' + id);
      node.evidence = evidence;
    }
    if (reason !== undefined) {
      if (typeof reason !== 'string' || !reason.trim()) throw new Error('Invalid state reason: ' + id);
      node.reason = reason;
    }
    if (merge !== undefined) {
      if (!key(merge) || variant !== undefined || component !== undefined || screen !== undefined ||
          !reason) throw new Error('A merged state needs a target and reason: ' + id);
      node.merge = merge;
    } else if (variant !== undefined) {
      if (!key(variant) || !key(screen) || (component !== undefined && !key(component))) {
        throw new Error('A variant needs a board and variant name: ' + id);
      }
      Object.assign(node,{screen,variant});
      if (component) node.component = component;
    } else if (screen !== undefined || component !== undefined) {
      throw new Error('Use a screen ID, a variant or a merge for ' + id);
    }
    byId.set(id,node);
    return node;
  });

  function lookup(id) {
    if (!byId.has(id)) throw new Error('Unknown state: ' + id);
    return byId.get(id);
  }
  for (const node of nodes) {
    if (!node.merge) continue;
    // A direct destination keeps merges unambiguous, even after later edits.
    if (lookup(node.merge).merge) throw new Error('Merge directly into a visible state: ' + node.id);
  }

  const entries = start === undefined ? [nodes[0].id] : Array.isArray(start) ? start : [start];
  if (!entries.length || !Array.isArray(edges)) throw new Error('Provide an entry and a list of transitions');
  const next = new Map(nodes.map(node=>[node.id, new Set(node.merge ? [node.merge] : [])]));
  const transitions = edges.map(edge => {
    if (!Array.isArray(edge) || edge.length !== 3 || typeof edge[1] !== 'string' || !edge[1].trim()) {
      throw new Error('A transition is [source, trigger, destination]');
    }
    const [from,on,to] = edge;
    lookup(from);
    lookup(to);
    next.get(from).add(to);
    return [from,on,to];
  });
  const reachable = new Set(entries);
  for (const id of reachable) {
    lookup(id);
    for (const target of next.get(id)) reachable.add(target);
  }
  const missing = nodes.filter(node=>!reachable.has(node.id));
  if (missing.length) throw new Error('Unreachable states: ' + missing.map(n=>n.id).join(', '));
  return {start:[...entries],states:nodes,edges:transitions};
}

// Resolve a decision back to its physical board. Several states can share it.
export function stateTargets(map) {
  const targets = new Map();
  for (const node of map.states) {
    if (!node.merge) targets.set(node.id,node.screen ?? node.id);
  }
  for (const node of map.states) {
    if (node.merge) targets.set(node.id,targets.get(node.merge));
  }
  return targets;
}
