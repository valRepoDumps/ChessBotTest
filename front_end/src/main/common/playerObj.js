import { pathToFileURL } from 'node:url';
import { DEFAULT_PROFILE_IMG } from './constants.js';

export class PlayerObj {
    constructor(name, elo, imgSrc = DEFAULT_PROFILE_IMG, id = null) {
        this.id = id;
        this.name = name;
        this.elo = elo;
        this.imgSrc = imgSrc;   // was ignoring the argument before
    }

    /**
     * Builds a PlayerObj from PlayerState.toJson() ({id, name, elo, imageFile}) plus the optional
     * absolute picture path the backend sends beside it. The renderer gets a file:// URL it can
     * put straight into <img src>, or the default image when the player has no picture.
     */
    static fromBackend(json, imagePath) {
        const img = imagePath ? pathToFileURL(imagePath).href : DEFAULT_PROFILE_IMG;
        return new PlayerObj(json.name, json.elo, img, json.id);
    }
}
