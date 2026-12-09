const entrance = document.querySelector(".cross-link");
const entranceAudio = document.querySelector("#entrance-audio");
const sanctuary = document.querySelector("#ritual");
const roomMusic = document.querySelector("#room-music");
roomMusic.volume = 0.24;

const incantations = document.querySelector(".entrance-incantations");
const incantationTemplate = incantations.firstElementChild;
const incantationPositions = [
  [19, 21, 26, 9],
  [81, 20, 74, 9],
  [15, 51, 26, 18],
  [85, 49, 74, 82],
  [22, 80, 26, 91],
  [78, 80, 74, 91],
];

function placeIncantations() {
  const positions = incantationPositions.slice();
  const count = 3;
  const phrases = [];
  let delay = 0;
  for (let i = 0; i < count; i++) {
    const index = Math.floor(Math.random() * positions.length);
    const [[x, y, mobileX, mobileY]] = positions.splice(index, 1);
    const phrase = incantationTemplate.cloneNode(true);
    phrase.style.setProperty("--incantation-x", x + "%");
    phrase.style.setProperty("--incantation-y", y + "%");
    phrase.style.setProperty("--incantation-mobile-x", mobileX + "%");
    phrase.style.setProperty("--incantation-mobile-y", mobileY + "%");
    phrase.style.setProperty("--incantation-delay", delay + "ms");
    phrase.style.setProperty(
      "--incantation-size",
      (0.79 + Math.random() * 0.46).toFixed(2),
    );
    phrase.style.setProperty(
      "--incantation-duration",
      2000 + Math.floor(Math.random() * 480) + "ms",
    );
    delay += 475 + Math.floor(Math.random() * 175);
    phrases.push(phrase);
  }
  incantations.replaceChildren(...phrases);
}

placeIncantations();
setInterval(placeIncantations, 4550);

entrance.addEventListener("click", () => {
  roomMusic
    .play()
    .catch((error) => console.warn("Room music could not play.", error));
  entranceAudio.currentTime = 0;
  entranceAudio
    .play()
    .catch((error) => console.warn("Entrance sound could not play.", error));
  sanctuary.hidden = false;
  entrance.setAttribute("aria-expanded", "true");
  sanctuary.focus({ preventScroll: true });
  sanctuary.scrollIntoView();
  sanctuary.dispatchEvent(new Event("ritual-entered"));
});
