class VariedScroller extends Scroller {
  constructor(page, options = {}) {
    super(page);
    this.rotationInterval = options.rotationInterval || 100;
    this.rotationIntervalSD = options.rotationIntervalSD || 100;
    this.minRotations = options.minRotations || 1;
    this.maxRotations = options.maxRotations || 5;
  }

  randomDelay(mean, sigma) {
    const delay = Math.max(0, this.normalVar(mean, sigma));
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  normalVar(mean, sigma) {
    let u = 0, v = 0;
    while(u === 0) u = Math.random();
    while(v === 0) v = Math.random();
    let num = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return mean + sigma * num;
  }

  async scroll() {
    const rotations = Math.floor(Math.random() * (this.maxRotations - this.minRotations + 1)) + this.minRotations;
    for(let i = 0; i < rotations; i++) {
      await this.scrollRotation(); 
      await this.randomDelay(this.rotationInterval, this.rotationIntervalSD);
    }
  }
}
