const ccBy = 'https://creativecommons.org/licenses/by/4.0/';

export const DISEASE_REFERENCE_PHOTOS = {
  healthy: {
    image: require('../../assets/disease-reference/healthy.jpg'),
    caption: 'Piglets with clear skin around the face and ears.',
    credit: 'USDA Natural Resources Conservation Service',
    source: 'https://commons.wikimedia.org/wiki/File:Piglets_in_a_pigpen_(head_closeup).jpg',
    license: 'Public domain (U.S.)',
  },
  exudative_epidermitis: {
    image: require('../../assets/disease-reference/exudative-epidermitis.jpg'),
    caption: 'Piglets with widespread crusting in a case of exudative epidermitis with staphylococcal pyoderma.',
    credit: 'Schwarz et al. (2021), figure 1',
    source: 'https://www.mdpi.com/2079-6382/10/7/840',
    license: 'CC BY 4.0',
    licenseUrl: ccBy,
  },
  sarcoptic_mange: {
    image: require('../../assets/disease-reference/sarcoptic-mange.jpg'),
    caption: 'Miniature pig with sarcoptic mange, patchy hair loss, and crusted skin.',
    credit: 'Grahofer et al. (2018), figure 1',
    source: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5850925/#Fig1',
    license: 'CC BY 4.0',
    licenseUrl: ccBy,
  },
  swine_pox: {
    image: require('../../assets/disease-reference/swine-pox.jpg'),
    caption: 'Piglets with swinepox lesions on the head and body. The inset shows lesions around an ear.',
    credit: 'Richter et al. (2025), figure 1',
    source: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12398465/',
    license: 'CC BY 4.0',
    licenseUrl: ccBy,
  },
};
