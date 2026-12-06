const { reading } = require('./measurements');

module.exports = function garage(a, write, matter) {
  const { MainState, CurrentPosition, TargetPosition, ClosureError } = matter.clusters.ClosureControl;
  const get = field => a.storage.getItemSync('http-webhook-' + field + '-' + a.id);
  return {
    type: 'Closure',
    state() {
      const current = reading(get('current-door-state'), 0, 4);
      const target = reading(get('target-door-state'), 0, 1);
      const blocked = get('obstruction-detected');
      const obstruction = blocked === true || blocked === 'true';
      const moving = current === 2 || current === 3;
      const positions = [CurrentPosition.FullyOpened, CurrentPosition.FullyClosed,
        CurrentPosition.PartiallyOpened, CurrentPosition.PartiallyOpened, CurrentPosition.PartiallyOpened];
      const targets = [TargetPosition.MoveToFullyOpen, TargetPosition.MoveToFullyClosed];
      const direction = moving ? current - 2 : target;
      return { closureControl: {
        mainState: obstruction ? MainState.Error : (moving ? MainState.Moving : MainState.Stopped),
        currentErrorList: obstruction ? [ClosureError.BlockedBySensor] : [],
        overallCurrentState: { position: current === null ? null : positions[current], secureState: current === null ? null : current === 1 },
        overallTargetState: { position: direction === null ? null : targets[direction] }
      } };
    },
    handlers: { closureControl: {
      moveTo({ position }) {
        if (position !== TargetPosition.MoveToFullyOpen && position !== TargetPosition.MoveToFullyClosed) {
          throw new matter.status.InvalidAction('The garage supports fully open and fully closed targets.');
        }
        const open = position === TargetPosition.MoveToFullyOpen;
        if (!(open ? a.setTargetDoorStateOpenURL : a.setTargetDoorStateCloseURL)) {
          throw new matter.status.InvalidAction('No garage door action is configured for this target.');
        }
        return write('TargetDoorState', open ? 0 : 1);
      },
      stop() { throw new matter.status.InvalidAction('The garage door has no stop action.'); }
    } }
  };
};
