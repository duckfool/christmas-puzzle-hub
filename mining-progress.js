window.miningProgress = {
  label: '“Completed”',
  ironCleared(mine) {
    return Array.isArray(mine?.ironMined) &&
      mine.ironMined.includes('left') && mine.ironMined.includes('right');
  }
};