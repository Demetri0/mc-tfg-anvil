/** Modal presence belongs to one App; overlapping drawers each release their own entry. */
export interface ModalState {
  readonly open: boolean
  enter(): () => void
}

export function createModalState(): ModalState {
  let count = $state(0)
  return {
    get open() {
      return count > 0
    },
    enter() {
      count++
      let left = false
      return () => {
        if (left) return
        left = true
        count--
      }
    },
  }
}
