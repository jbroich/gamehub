const picturesPerCheck = 45;
/** Very slow devices would otherwise wait a minute for a simpler picture. */
const secondsPerCheck = 1.5;
/** After a single picture like this, the page was in the background. */
const shortestPause = 0.4;

/** Finds out whether a device needs too long for its pictures. */
export class SpeedCheck {
  private pictureCount = 0;
  private measuredSeconds = 0;
  private wasPreviousLong = false;

  /**
   * @param seconds since the previous picture
   * @param slowestPicture how many seconds are still fine on average
   * @returns whether the pictures should get simpler
   */
  isTooSlow(seconds: number, slowestPicture: number): boolean {
    const isLong = seconds > shortestPause;
    // Several long ones in a row are no pause, but a very slow device.
    const isPause = isLong && !this.wasPreviousLong;
    this.wasPreviousLong = isLong;
    if (isPause) return false;
    this.pictureCount++;
    this.measuredSeconds += seconds;
    if (
      this.pictureCount < picturesPerCheck &&
      this.measuredSeconds < secondsPerCheck
    ) {
      return false;
    }
    const isSlow = this.measuredSeconds / this.pictureCount > slowestPicture;
    this.pictureCount = 0;
    this.measuredSeconds = 0;
    return isSlow;
  }
}
