/* ==================== DOMAIN: Baum ====================
   ItemTree kennt die Hierarchie der Items und die geerbte Pause. */
import { itemStore } from '../core/state.js';
import { clock } from './date.js';

const Postponement = Object.freeze({ NONE: '', OWN: 'own', INHERITED: 'inh', WAITING: 'wait' });

class ItemTree {
  constructor(readItems, clock) {
    this.readItems = readItems;
    this.clock = clock;
  }
  findById(id) {
    return this.readItems().find(item => item.id === id);
  }
  childrenOf(parentId) {
    return this.readItems().filter(item => item.parentId === parentId).sort((a, b) => a.order - b.order);
  }
  depthFirstIds(parentId = null) {
    return this.childrenOf(parentId).flatMap(child => [child.id, ...this.depthFirstIds(child.id)]);
  }
  descendantIdsOf(id) {
    return this.depthFirstIds(id);
  }
  parentOf(item) {
    return item.parentId ? this.findById(item.parentId) : null;
  }
  postponementOf(item) {
    const todayIsoDate = this.clock.todayIsoDate();
    for (let node = item; node; node = this.parentOf(node)) {
      if (node.postponedUntil && node.postponedUntil > todayIsoDate) {
        return node === item ? Postponement.OWN : Postponement.INHERITED;
      }
    }
    return Postponement.NONE;
  }
}
const itemTree = new ItemTree(() => itemStore.items, clock);


const ItemKind = Object.freeze({ TASK: 'task', CATEGORY: 'category' });
const isCategory = item => item.kind === ItemKind.CATEGORY;

export { Postponement, ItemTree, itemTree, ItemKind, isCategory };
